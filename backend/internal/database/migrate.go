package database

import (
	"context"
	"fmt"
	"log"
	"sort"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/aruthtale/arutha/backend/migrations"
)

// migrasi adalah satu berkas *.up.sql beserta nomor versinya.
type migrasi struct {
	versi int
	nama  string
	sql   string
}

// daftarMigrasi membaca migrasi tersemat, terurut versi menaik.
func daftarMigrasi() ([]migrasi, error) {
	entri, err := migrations.FS.ReadDir(".")
	if err != nil {
		return nil, err
	}
	var hasil []migrasi
	for _, e := range entri {
		nama := e.Name()
		if !strings.HasSuffix(nama, ".up.sql") {
			continue
		}
		nomor, _, ok := strings.Cut(nama, "_")
		if !ok {
			return nil, fmt.Errorf("nama migrasi tidak dikenal: %s", nama)
		}
		versi, err := strconv.Atoi(nomor)
		if err != nil {
			return nil, fmt.Errorf("nomor migrasi tidak valid: %s", nama)
		}
		isi, err := migrations.FS.ReadFile(nama)
		if err != nil {
			return nil, err
		}
		hasil = append(hasil, migrasi{versi: versi, nama: nama, sql: string(isi)})
	}
	sort.Slice(hasil, func(i, j int) bool { return hasil[i].versi < hasil[j].versi })
	for i := 1; i < len(hasil); i++ {
		if hasil[i].versi == hasil[i-1].versi {
			return nil, fmt.Errorf("versi migrasi ganda: %d", hasil[i].versi)
		}
	}
	return hasil, nil
}

// penandaVersi adalah kueri boolean untuk menebak versi yang SUDAH diterapkan
// pada basis data lama yang belum punya tabel pelacak (migrasi dulu diterapkan
// manual). Hanya dipakai sekali saat tabel pelacak masih kosong tetapi tabel
// pengguna sudah ada; sesudah itu tabel pelacak yang jadi sumber kebenaran.
var penandaVersi = map[int]string{
	1:  `SELECT to_regclass('public.arutha_user') IS NOT NULL`,
	2:  `SELECT to_regclass('public.arutha_global_quests') IS NOT NULL`,
	3:  `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_user' AND column_name='google_id')`,
	4:  `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_user' AND column_name='tutorial_at')`,
	5:  `SELECT to_regclass('public.arutha_name_change') IS NOT NULL`,
	6:  `SELECT to_regclass('public.idx_stat_history_user_time') IS NOT NULL`,
	7:  `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_mail' AND column_name='kind')`,
	8:  `SELECT to_regclass('public.arutha_quest_report') IS NOT NULL`,
	9:  `SELECT to_regclass('public.arutha_tarot_draw') IS NOT NULL`,
	10: `SELECT to_regclass('public.arutha_tutorial') IS NOT NULL`,
	11: `SELECT to_regclass('public.arutha_talent_roll') IS NOT NULL`,
	12: `SELECT to_regclass('public.arutha_admin_action') IS NOT NULL`,
	13: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_talent_roll' AND column_name='tukar')`,
	14: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_user' AND column_name='bio')`,
	15: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_quest_log' AND column_name='konsekuensi')`,
	16: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_user' AND column_name='reroll_bakat')`,
	17: `SELECT COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.arutha_user')), false)`,
	18: `SELECT to_regclass('public.arutha_device_token') IS NOT NULL`,
	19: `SELECT to_regclass('public.password_reset_tokens') IS NOT NULL`,
	20: `SELECT to_regclass('public.idx_gqs_satu_disetujui') IS NOT NULL`,
	21: `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='arutha_user' AND column_name='username_changed_at')`,
	22: `SELECT COALESCE((SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.password_reset_tokens')), false)`,
}

// TerapkanMigrasi menerapkan migrasi yang belum tercatat, dalam satu
// transaksi dengan kunci advisory supaya dua instans yang start bersamaan
// tidak saling tabrak. Dipanggil sekali saat start, sebelum server menerima
// permintaan: skema produksi tidak boleh tertinggal dari kode yang ter-deploy.
func TerapkanMigrasi(ctx context.Context, pool *pgxpool.Pool) error {
	semua, err := daftarMigrasi()
	if err != nil {
		return err
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("mulai transaksi migrasi: %w", err)
	}
	defer tx.Rollback(ctx) //nolint:errcheck // rollback sesudah commit tidak berbahaya

	// Kunci per-transaksi: aman di pooler mode transaksi Supabase.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, int64(727001)); err != nil {
		return fmt.Errorf("kunci migrasi: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS arutha_schema_migrations (
			versi INTEGER PRIMARY KEY,
			nama TEXT NOT NULL,
			diterapkan_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)`); err != nil {
		return fmt.Errorf("tabel pelacak migrasi: %w", err)
	}

	tercatat := map[int]bool{}
	rows, err := tx.Query(ctx, `SELECT versi FROM arutha_schema_migrations`)
	if err != nil {
		return err
	}
	for rows.Next() {
		var v int
		if err := rows.Scan(&v); err != nil {
			rows.Close()
			return err
		}
		tercatat[v] = true
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}

	// Basis data lama tanpa pelacak: tandai versi yang penandanya sudah ada
	// sebagai baseline, jangan jalankan ulang migrasi lama yang tidak
	// idempoten. Berhenti di versi pertama yang penandanya belum ada —
	// sisanya diterapkan sungguhan di bawah.
	if len(tercatat) == 0 {
		var adaPengguna bool
		if err := tx.QueryRow(ctx, penandaVersi[1]).Scan(&adaPengguna); err != nil {
			return err
		}
		if adaPengguna {
			for _, m := range semua {
				penanda, ok := penandaVersi[m.versi]
				if !ok {
					break
				}
				var sudah bool
				if err := tx.QueryRow(ctx, penanda).Scan(&sudah); err != nil {
					return fmt.Errorf("penanda migrasi %d: %w", m.versi, err)
				}
				if !sudah {
					break
				}
				if _, err := tx.Exec(ctx,
					`INSERT INTO arutha_schema_migrations (versi, nama) VALUES ($1, $2)`,
					m.versi, m.nama+" (baseline)"); err != nil {
					return err
				}
				tercatat[m.versi] = true
				log.Printf("migrasi %s ditandai baseline (sudah ada di basis data)", m.nama)
			}
		}
	}

	for _, m := range semua {
		if tercatat[m.versi] {
			continue
		}
		if _, err := tx.Exec(ctx, m.sql); err != nil {
			return fmt.Errorf("migrasi %s gagal: %w", m.nama, err)
		}
		if _, err := tx.Exec(ctx,
			`INSERT INTO arutha_schema_migrations (versi, nama) VALUES ($1, $2)`,
			m.versi, m.nama); err != nil {
			return err
		}
		log.Printf("migrasi %s diterapkan", m.nama)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit migrasi: %w", err)
	}
	return nil
}
