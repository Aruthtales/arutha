package handlers

// Tes integrasi alur misi spesial buatan admin:
//
//   - misi aktif yang syarat levelnya belum terpenuhi TETAP tampil di daftar
//     pengguna, berpenanda terkunci;
//   - bukti yang dikirim masuk antrean "pending" tanpa XP dan tanpa AI;
//   - hanya admin yang bisa menyetujui/menolak (pengguna biasa 403, termasuk
//     yang memalsukan klaim peran admin di token);
//   - persetujuan mencairkan XP tepat satu kali (pengulangan idempoten),
//     penolakan tidak mencairkan apa pun dan pengguna boleh mengajukan ulang.
//
// Tes ini butuh Postgres sungguhan karena yang diuji justru penjaga di SQL
// (WHERE status = 'pending', indeks unik parsial, keputusan+hadiah atomik) —
// mock tidak akan membuktikan apa pun tentang itu. Jalankan dengan:
//
//	ARUTHA_TEST_DATABASE_URL=postgres://… go test ./internal/handlers/ -run MisiSpesial
//
// Tanpa variabel itu tes dilewati (CI tidak menyediakan basis data). Tes
// membuat skema sementara sendiri dan membuangnya sesudah selesai, jadi aman
// diarahkan ke basis data pengembangan kosong mana pun.

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	dbgen "github.com/aruthtale/arutha/backend/internal/db"
	"github.com/aruthtale/arutha/backend/internal/middleware"
)

// siapkanBasisDataUji membuat skema sementara, menerapkan seluruh migrasi
// (kecuali seed dan migrasi RLS khusus skema public Supabase), dan
// mengembalikan pool yang search_path-nya menunjuk skema itu.
func siapkanBasisDataUji(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("ARUTHA_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("ARUTHA_TEST_DATABASE_URL kosong — tes integrasi misi spesial dilewati")
	}
	ctx := context.Background()

	poolAwal, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("konek basis data uji: %v", err)
	}
	skema := fmt.Sprintf("arutha_uji_%d", time.Now().UnixNano())
	if _, err := poolAwal.Exec(ctx, "CREATE SCHEMA "+skema); err != nil {
		poolAwal.Close()
		t.Fatalf("buat skema uji: %v", err)
	}
	t.Cleanup(func() {
		_, _ = poolAwal.Exec(context.Background(), "DROP SCHEMA "+skema+" CASCADE")
		poolAwal.Close()
	})

	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatalf("parse DSN uji: %v", err)
	}
	cfg.AfterConnect = func(ctx context.Context, conn *pgx.Conn) error {
		_, err := conn.Exec(ctx, "SET search_path TO "+skema)
		return err
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("pool skema uji: %v", err)
	}
	t.Cleanup(pool.Close)

	berkas, err := filepath.Glob(filepath.Join("..", "..", "migrations", "*.up.sql"))
	if err != nil || len(berkas) == 0 {
		t.Fatalf("migrasi tidak ditemukan: %v", err)
	}
	sort.Strings(berkas)
	for _, b := range berkas {
		nama := filepath.Base(b)
		// 000002 = data seed; 000017/000018 menyentuh skema public
		// (RLS Supabase) dan tidak relevan untuk alur ini.
		if strings.HasPrefix(nama, "000002_") || strings.HasPrefix(nama, "000017_") || strings.HasPrefix(nama, "000018_") {
			continue
		}
		isi, err := os.ReadFile(b)
		if err != nil {
			t.Fatalf("baca migrasi %s: %v", nama, err)
		}
		if _, err := pool.Exec(ctx, string(isi)); err != nil {
			t.Fatalf("terapkan migrasi %s: %v", nama, err)
		}
	}
	return pool
}

// aplikasiUji merakit rute misi spesial persis seperti cmd/api/main.go:
// RequireAdmin menjaga kelompok /admin, dan identitas datang dari Locals
// (di produksi diisi RequireAuth dari token).
func aplikasiUji(h *Handler) *fiber.App {
	app := fiber.New(fiber.Config{ErrorHandler: func(c *fiber.Ctx, err error) error {
		kode := fiber.StatusInternalServerError
		pesan := "terjadi kesalahan pada server"
		if e, ok := err.(*fiber.Error); ok {
			kode, pesan = e.Code, e.Message
		}
		return c.Status(kode).JSON(fiber.Map{"error": pesan})
	}})
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("userID", c.Get("X-Uji-User"))
		c.Locals("role", c.Get("X-Uji-Role"))
		return c.Next()
	})
	app.Get("/misi-spesial", h.MisiSpesialSaya)
	app.Post("/misi-spesial/:id/ajukan", h.AjukanMisiSpesial)
	app.Get("/me", h.Me)
	app.Patch("/me", h.UpdateMe)
	admin := app.Group("/admin", middleware.RequireAdmin())
	admin.Get("/pengajuan", h.DaftarPengajuanSpesial)
	admin.Post("/pengajuan/:id", h.PutuskanPengajuan)
	admin.Get("/misi-spesial", h.DaftarMisiSpesial)
	admin.Post("/misi-spesial", h.BuatMisiSpesial)
	admin.Post("/misi-spesial/:id", h.UbahMisiSpesial)
	admin.Post("/pengguna/:id/reset", h.ResetProgresPengguna)
	return app
}

func panggil(t *testing.T, app *fiber.App, metode, jalur, pengguna, peran, badan string) (int, map[string]any) {
	t.Helper()
	var pembaca io.Reader
	if badan != "" {
		pembaca = strings.NewReader(badan)
	}
	req := httptest.NewRequest(metode, jalur, pembaca)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Uji-User", pengguna)
	req.Header.Set("X-Uji-Role", peran)
	resp, err := app.Test(req, -1)
	if err != nil {
		t.Fatalf("%s %s: %v", metode, jalur, err)
	}
	defer resp.Body.Close()
	isi, _ := io.ReadAll(resp.Body)
	var hasil map[string]any
	if len(isi) > 0 {
		if err := json.Unmarshal(isi, &hasil); err != nil {
			t.Fatalf("%s %s: jawaban bukan JSON (%s): %v", metode, jalur, isi, err)
		}
	}
	return resp.StatusCode, hasil
}

func TestMisiSpesialAlurAdmin(t *testing.T) {
	pool := siapkanBasisDataUji(t)
	ctx := context.Background()
	h := &Handler{Q: dbgen.New(pool), notifikasi: newHubNotifikasi()}
	app := aplikasiUji(h)

	// ── Data awal: satu admin, satu pengguna level 1, tiga misi ──
	var adminID, penggunaID string
	err := pool.QueryRow(ctx, `
		INSERT INTO arutha_user (username, email, password_hash, role, level, xp)
		VALUES ('adminuji', 'admin@uji.local', 'x', 'admin', 5, 5000) RETURNING id::text`).Scan(&adminID)
	if err != nil {
		t.Fatalf("buat admin: %v", err)
	}
	err = pool.QueryRow(ctx, `
		INSERT INTO arutha_user (username, email, password_hash, role, level, xp)
		VALUES ('penggunauji', 'pengguna@uji.local', 'x', 'user', 1, 0) RETURNING id::text`).Scan(&penggunaID)
	if err != nil {
		t.Fatalf("buat pengguna: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO character_profile (user_id, karma) VALUES ($1, 50)`, penggunaID); err != nil {
		t.Fatalf("buat profil: %v", err)
	}

	buatMisi := func(judul string, xp, minLevel int, aktif bool) string {
		var id string
		err := pool.QueryRow(ctx, `
			INSERT INTO arutha_global_quests (title, description, type, dimension, xp_reward, min_level, is_active, created_by)
			VALUES ($1, 'deskripsi', 'special', 'karma', $2, $3, $4, $5) RETURNING id::text`,
			judul, xp, minLevel, aktif, adminID).Scan(&id)
		if err != nil {
			t.Fatalf("buat misi %s: %v", judul, err)
		}
		return id
	}
	// Kasus nyatanya: 2500 XP, syarat Lv 2, pengguna masih Lv 1.
	misiTerkunci := buatMisi("Bagikan aplikasi ini ke teman kalian", 2500, 2, true)
	misiTerbuka := buatMisi("Misi terbuka", 100, 1, true)
	misiNonaktif := buatMisi("Misi nonaktif", 500, 1, false)

	xpPengguna := func() (int, int, int) {
		var xp, level, karma int
		err := pool.QueryRow(ctx, `
			SELECT u.xp, u.level, c.karma FROM arutha_user u
			JOIN character_profile c ON c.user_id = u.id WHERE u.id = $1`, penggunaID).Scan(&xp, &level, &karma)
		if err != nil {
			t.Fatalf("baca XP pengguna: %v", err)
		}
		return xp, level, karma
	}
	daftarSaya := func() map[string]map[string]any {
		kode, hasil := panggil(t, app, http.MethodGet, "/misi-spesial", penggunaID, "user", "")
		if kode != http.StatusOK {
			t.Fatalf("GET /misi-spesial = %d (%v)", kode, hasil)
		}
		perID := map[string]map[string]any{}
		for _, m := range hasil["misi"].([]any) {
			baris := m.(map[string]any)
			perID[baris["id"].(string)] = baris
		}
		return perID
	}

	// ── 1. Misi terkunci level tetap tampil, berpenanda ──
	daftar := daftarSaya()
	terkunci, ada := daftar[misiTerkunci]
	if !ada {
		t.Fatalf("misi spesial terkunci tidak ada di daftar pengguna: %v", daftar)
	}
	if terkunci["terkunci"] != true || terkunci["memenuhi_level"] != false {
		t.Errorf("penanda terkunci salah: %v", terkunci)
	}
	if terkunci["min_level"] != float64(2) || terkunci["level_pengguna"] != float64(1) {
		t.Errorf("info syarat level salah: %v", terkunci)
	}
	if terkunci["status_pengajuan"] != "" {
		t.Errorf("status awal harus kosong: %v", terkunci)
	}
	if _, ada := daftar[misiNonaktif]; ada {
		t.Errorf("misi nonaktif tidak boleh tampil ke pengguna")
	}

	// ── 2. Misi terkunci tidak bisa diajukan lewat API ──
	kode, hasil := panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerkunci+"/ajukan",
		penggunaID, "user", `{"bukti":"sudah saya bagikan ke tiga teman lewat WhatsApp"}`)
	if kode != http.StatusForbidden {
		t.Fatalf("ajukan misi terkunci = %d, mau 403 (%v)", kode, hasil)
	}

	// ── 3. Kirim bukti: masuk antrean pending, XP belum cair ──
	kode, hasil = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerbuka+"/ajukan",
		penggunaID, "user", `{"bukti":"bukti pengerjaan misi terbuka yang cukup jelas"}`)
	if kode != http.StatusOK || hasil["status_pengajuan"] != "pending" {
		t.Fatalf("ajukan misi terbuka = %d (%v)", kode, hasil)
	}
	pengajuanID, _ := hasil["pengajuan_id"].(string)
	if pengajuanID == "" {
		t.Fatalf("pengajuan_id kosong: %v", hasil)
	}
	if xp, _, _ := xpPengguna(); xp != 0 {
		t.Fatalf("XP cair sebelum admin menyetujui: %d", xp)
	}
	if daftarSaya()[misiTerbuka]["status_pengajuan"] != "pending" {
		t.Fatalf("status menunggu tidak terlihat di daftar pengguna")
	}

	// Pengajuan kembar selagi menunggu ditolak.
	kode, _ = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerbuka+"/ajukan",
		penggunaID, "user", `{"bukti":"bukti kedua yang seharusnya ditolak server"}`)
	if kode != http.StatusConflict {
		t.Fatalf("pengajuan kembar = %d, mau 409", kode)
	}

	// ── 4. Pengguna biasa tidak bisa memutuskan, walau klaim tokennya admin ──
	kode, _ = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		penggunaID, "user", `{"status":"approved","catatan":"setujui sendiri"}`)
	if kode != http.StatusForbidden {
		t.Fatalf("non-admin memutuskan = %d, mau 403", kode)
	}
	kode, _ = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		penggunaID, "admin", `{"status":"approved","catatan":"klaim peran palsu"}`)
	if kode != http.StatusForbidden {
		t.Fatalf("klaim admin palsu memutuskan = %d, mau 403", kode)
	}
	if xp, _, _ := xpPengguna(); xp != 0 {
		t.Fatalf("XP cair lewat jalur non-admin: %d", xp)
	}

	// ── 5. Admin menolak: tidak ada XP, pengguna boleh mengajukan ulang ──
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		adminID, "admin", `{"status":"rejected","catatan":"buktinya kurang jelas"}`)
	if kode != http.StatusOK || hasil["status"] != "rejected" || hasil["xp_diberikan"] != float64(0) {
		t.Fatalf("admin menolak = %d (%v)", kode, hasil)
	}
	if xp, _, karma := xpPengguna(); xp != 0 || karma != 50 {
		t.Fatalf("penolakan mengubah XP/dimensi: xp=%d karma=%d", xp, karma)
	}
	baris := daftarSaya()[misiTerbuka]
	if baris["status_pengajuan"] != "rejected" || baris["catatan_admin"] != "buktinya kurang jelas" {
		t.Fatalf("hasil penolakan tidak terlihat pengguna: %v", baris)
	}

	kode, hasil = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerbuka+"/ajukan",
		penggunaID, "user", `{"bukti":"bukti ulang yang jauh lebih jelas dan rinci"}`)
	if kode != http.StatusOK || hasil["status_pengajuan"] != "pending" {
		t.Fatalf("ajukan ulang sesudah ditolak = %d (%v)", kode, hasil)
	}
	pengajuanID = hasil["pengajuan_id"].(string)
	// Daftar tidak boleh menggandakan misi yang punya dua riwayat pengajuan.
	if got := len(daftarSaya()); got != 2 {
		t.Fatalf("daftar misi = %d baris, mau 2 (tanpa duplikat riwayat)", got)
	}

	// ── 6. Admin menyetujui: XP cair tepat sekali ──
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		adminID, "admin", `{"status":"approved","catatan":"bagus"}`)
	if kode != http.StatusOK || hasil["xp_diberikan"] != float64(100) {
		t.Fatalf("admin menyetujui = %d (%v)", kode, hasil)
	}
	if xp, level, karma := xpPengguna(); xp != 100 || level != 1 || karma != 51 {
		t.Fatalf("sesudah disetujui xp=%d level=%d karma=%d, mau 100/1/51", xp, level, karma)
	}

	// Pengulangan keputusan yang sama: idempoten, tanpa XP kedua.
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		adminID, "admin", `{"status":"approved","catatan":"klik ganda"}`)
	if kode != http.StatusOK || hasil["sudah_diputus"] != true || hasil["xp_diberikan"] != float64(100) {
		t.Fatalf("pengulangan persetujuan = %d (%v)", kode, hasil)
	}
	if xp, _, karma := xpPengguna(); xp != 100 || karma != 51 {
		t.Fatalf("XP cair dua kali: xp=%d karma=%d", xp, karma)
	}

	// Keputusan berlawanan sesudah diputus ditolak.
	kode, _ = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanID,
		adminID, "admin", `{"status":"rejected","catatan":"berubah pikiran"}`)
	if kode != http.StatusConflict {
		t.Fatalf("membalik keputusan = %d, mau 409", kode)
	}

	// Misi yang sudah disetujui tidak bisa diajukan lagi untuk memanen XP.
	kode, _ = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerbuka+"/ajukan",
		penggunaID, "user", `{"bukti":"mengajukan lagi misi yang sudah disetujui"}`)
	if kode != http.StatusConflict {
		t.Fatalf("ajukan sesudah disetujui = %d, mau 409", kode)
	}

	// ── 7. Misi 2500 XP sesudah naik level: rumus level SQL = rumus Go ──
	if _, err := pool.Exec(ctx, `UPDATE arutha_user SET xp = 750, level = 2 WHERE id = $1`, penggunaID); err != nil {
		t.Fatalf("naikkan level pengguna: %v", err)
	}
	if daftarSaya()[misiTerkunci]["terkunci"] != false {
		t.Fatalf("misi Lv 2 masih terkunci untuk pengguna Lv 2")
	}
	kode, hasil = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiTerkunci+"/ajukan",
		penggunaID, "user", `{"bukti":"sudah dibagikan ke teman dan mereka memasangnya"}`)
	if kode != http.StatusOK {
		t.Fatalf("ajukan misi 2500 XP = %d (%v)", kode, hasil)
	}
	if xp, _, _ := xpPengguna(); xp != 750 {
		t.Fatalf("XP 2500 cair sebelum persetujuan: xp=%d", xp)
	}
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+hasil["pengajuan_id"].(string),
		adminID, "admin", `{"status":"approved","catatan":"terverifikasi"}`)
	if kode != http.StatusOK || hasil["xp_diberikan"] != float64(2500) {
		t.Fatalf("setujui misi 2500 XP = %d (%v)", kode, hasil)
	}
	xp, level, _ := xpPengguna()
	if xp != 3250 || int32(level) != levelForXP(3250) {
		t.Fatalf("xp=%d level=%d, mau 3250/%d", xp, level, levelForXP(3250))
	}

	// ── 8. Misi nonaktif / tidak ada ──
	kode, _ = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiNonaktif+"/ajukan",
		penggunaID, "user", `{"bukti":"mengajukan misi yang sudah ditutup admin"}`)
	if kode != http.StatusConflict {
		t.Fatalf("ajukan misi nonaktif = %d, mau 409", kode)
	}
	kode, _ = panggil(t, app, http.MethodPost, "/misi-spesial/00000000-0000-0000-0000-000000000001/ajukan",
		penggunaID, "user", `{"bukti":"mengajukan misi yang tidak pernah ada"}`)
	if kode != http.StatusNotFound {
		t.Fatalf("ajukan misi tidak ada = %d, mau 404", kode)
	}

	// ── 9. Persetujuan bersamaan: XP tetap cair tepat sekali ──
	misiLomba := buatMisi("Misi perlombaan", 300, 1, true)
	kode, hasil = panggil(t, app, http.MethodPost, "/misi-spesial/"+misiLomba+"/ajukan",
		penggunaID, "user", `{"bukti":"bukti misi perlombaan yang cukup jelas"}`)
	if kode != http.StatusOK {
		t.Fatalf("ajukan misi perlombaan = %d (%v)", kode, hasil)
	}
	pengajuanLomba := hasil["pengajuan_id"].(string)
	xpSebelum, _, _ := xpPengguna()

	const penekan = 8
	kodeBersamaan := make(chan int, penekan)
	for i := 0; i < penekan; i++ {
		go func() {
			req := httptest.NewRequest(http.MethodPost, "/admin/pengajuan/"+pengajuanLomba,
				strings.NewReader(`{"status":"approved","catatan":"bersamaan"}`))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Uji-User", adminID)
			req.Header.Set("X-Uji-Role", "admin")
			resp, err := app.Test(req, -1)
			if err != nil {
				kodeBersamaan <- -1
				return
			}
			resp.Body.Close()
			kodeBersamaan <- resp.StatusCode
		}()
	}
	for i := 0; i < penekan; i++ {
		if kode := <-kodeBersamaan; kode != http.StatusOK {
			t.Errorf("persetujuan bersamaan ke-%d = %d, mau 200 (idempoten)", i, kode)
		}
	}
	if xp, _, _ := xpPengguna(); xp != xpSebelum+300 {
		t.Fatalf("XP sesudah %d persetujuan bersamaan = %d, mau %d (cair tepat sekali)",
			penekan, xp, xpSebelum+300)
	}
}
