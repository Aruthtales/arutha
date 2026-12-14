package handlers

// Tes integrasi tiga temuan baru (butuh Postgres, pola yang sama dengan
// misi_spesial_test.go — dilewati bila ARUTHA_TEST_DATABASE_URL kosong):
//
//   - kewajiban foto misi spesial tiga mode (wajib/opsional/tidak_perlu)
//     tersimpan, tampil ke pengguna, dan ditegakkan server saat mengajukan;
//     foto pengajuan tersimpan dan terlihat admin di antrean;
//   - reset progres admin mengembalikan statistik ke nilai AWAL pengguna
//     (dari jawaban perkenalan), bukan 50 semua, bakat/jatah tukar kembali
//     ke awal, dan reset berulang tidak menaikkan apa pun;
//   - pegangan hanya bisa diganti sekali per 7 hari, ditegakkan server,
//     dengan keterangan kapan boleh ganti lagi.

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	dbgen "github.com/aruthtale/arutha/backend/internal/db"
)

func buatPenggunaUji(t *testing.T, pool *pgxpool.Pool, username, peran string, level, xp int) string {
	t.Helper()
	var id string
	err := pool.QueryRow(context.Background(), `
		INSERT INTO arutha_user (username, email, password_hash, role, level, xp)
		VALUES ($1, $1 || '@uji.local', 'x', $2, $3, $4) RETURNING id::text`,
		username, peran, level, xp).Scan(&id)
	if err != nil {
		t.Fatalf("buat pengguna %s: %v", username, err)
	}
	return id
}

func TestKewajibanFotoMisiSpesial(t *testing.T) {
	pool := siapkanBasisDataUji(t)
	ctx := context.Background()
	h := &Handler{Q: dbgen.New(pool), notifikasi: newHubNotifikasi()}
	app := aplikasiUji(h)

	adminID := buatPenggunaUji(t, pool, "adminfoto", "admin", 5, 0)
	penggunaID := buatPenggunaUji(t, pool, "penggunafoto", "user", 5, 0)
	if _, err := pool.Exec(ctx, `INSERT INTO character_profile (user_id) VALUES ($1)`, penggunaID); err != nil {
		t.Fatalf("buat profil: %v", err)
	}

	buatMisi := func(judul, mode string) string {
		badan := `{"judul":"` + judul + `","deskripsi":"d","dimension":"karma",` +
			`"xp_reward":100,"min_level":1,"aktif":true`
		if mode != "" {
			badan += `,"kewajiban_foto":"` + mode + `"`
		}
		badan += `}`
		kode, hasil := panggil(t, app, http.MethodPost, "/admin/misi-spesial", adminID, "admin", badan)
		if kode != http.StatusOK {
			t.Fatalf("buat misi %s (%s) = %d (%v)", judul, mode, kode, hasil)
		}
		return hasil["id"].(string)
	}
	misiWajib := buatMisi("Misi wajib foto", "wajib")
	misiOpsional := buatMisi("Misi opsional foto", "") // tanpa field = opsional
	misiTidakPerlu := buatMisi("Misi tanpa foto", "tidak_perlu")

	// Mode tidak dikenal ditolak.
	kode, _ := panggil(t, app, http.MethodPost, "/admin/misi-spesial", adminID, "admin",
		`{"judul":"Misi mode aneh","xp_reward":10,"min_level":1,"aktif":true,"kewajiban_foto":"kadang"}`)
	if kode != http.StatusBadRequest {
		t.Fatalf("mode foto tidak dikenal = %d, mau 400", kode)
	}

	// Mode tampil di daftar pengguna dan daftar admin.
	kode, hasil := panggil(t, app, http.MethodGet, "/misi-spesial", penggunaID, "user", "")
	if kode != http.StatusOK {
		t.Fatalf("GET /misi-spesial = %d (%v)", kode, hasil)
	}
	modePerMisi := map[string]string{}
	for _, m := range hasil["misi"].([]any) {
		baris := m.(map[string]any)
		modePerMisi[baris["id"].(string)] = baris["kewajiban_foto"].(string)
	}
	if modePerMisi[misiWajib] != "wajib" || modePerMisi[misiOpsional] != "opsional" ||
		modePerMisi[misiTidakPerlu] != "tidak_perlu" {
		t.Fatalf("kewajiban_foto di daftar pengguna salah: %v", modePerMisi)
	}
	kode, hasil = panggil(t, app, http.MethodGet, "/admin/misi-spesial", adminID, "admin", "")
	if kode != http.StatusOK {
		t.Fatalf("GET /admin/misi-spesial = %d (%v)", kode, hasil)
	}
	for _, m := range hasil["misi"].([]any) {
		baris := m.(map[string]any)
		if baris["kewajiban_foto"] != modePerMisi[baris["id"].(string)] {
			t.Fatalf("kewajiban_foto admin != pengguna: %v", baris)
		}
	}

	ajukan := func(misiID, badan string) (int, map[string]any) {
		return panggil(t, app, http.MethodPost, "/misi-spesial/"+misiID+"/ajukan",
			penggunaID, "user", badan)
	}
	bukti := `"bukti":"bukti pengerjaan yang cukup jelas untuk dinilai"`

	// Wajib foto: tanpa foto ditolak jelas, foto dari luar ditolak.
	kode, hasil = ajukan(misiWajib, `{`+bukti+`}`)
	if kode != http.StatusBadRequest || !strings.Contains(hasil["error"].(string), "wajib foto") {
		t.Fatalf("wajib foto tanpa foto = %d (%v), mau 400 wajib foto", kode, hasil)
	}
	kode, _ = ajukan(misiWajib, `{`+bukti+`,"foto_bukti":"https://situs-lain.example/foto.jpg"}`)
	if kode != http.StatusBadRequest {
		t.Fatalf("foto dari situs luar = %d, mau 400", kode)
	}
	foto := "/uploads/123e4567-e89b-12d3-a456-426614174000.jpg"
	kode, hasil = ajukan(misiWajib, `{`+bukti+`,"foto_bukti":"`+foto+`"}`)
	if kode != http.StatusOK || hasil["foto_bukti"] != foto {
		t.Fatalf("wajib foto dengan foto = %d (%v)", kode, hasil)
	}
	pengajuanWajib := hasil["pengajuan_id"].(string)

	// Foto terlihat admin di antrean; XP belum cair sebelum approve.
	kode, hasil = panggil(t, app, http.MethodGet, "/admin/pengajuan?saring=pending", adminID, "admin", "")
	if kode != http.StatusOK {
		t.Fatalf("antrean = %d (%v)", kode, hasil)
	}
	terlihat := false
	for _, p := range hasil["pengajuan"].([]any) {
		baris := p.(map[string]any)
		if baris["id"] == pengajuanWajib {
			terlihat = baris["foto_bukti"] == foto && baris["kewajiban_foto"] == "wajib"
		}
	}
	if !terlihat {
		t.Fatalf("foto bukti tidak terlihat di antrean admin: %v", hasil)
	}
	var xp int
	if err := pool.QueryRow(ctx, `SELECT xp FROM arutha_user WHERE id = $1`, penggunaID).Scan(&xp); err != nil || xp != 0 {
		t.Fatalf("XP sebelum approve = %d (%v), mau 0", xp, err)
	}
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/pengajuan/"+pengajuanWajib,
		adminID, "admin", `{"status":"approved","catatan":"foto jelas"}`)
	if kode != http.StatusOK || hasil["xp_diberikan"] != float64(100) {
		t.Fatalf("approve misi wajib foto = %d (%v)", kode, hasil)
	}

	// Opsional & tidak_perlu: tanpa foto tetap boleh.
	if kode, hasil := ajukan(misiOpsional, `{`+bukti+`}`); kode != http.StatusOK {
		t.Fatalf("opsional tanpa foto = %d (%v)", kode, hasil)
	}
	if kode, hasil := ajukan(misiTidakPerlu, `{`+bukti+`}`); kode != http.StatusOK {
		t.Fatalf("tidak_perlu tanpa foto = %d (%v)", kode, hasil)
	}

	// Admin bisa mengubah mode misi yang sudah ada.
	kode, hasil = panggil(t, app, http.MethodPost, "/admin/misi-spesial/"+misiOpsional,
		adminID, "admin",
		`{"judul":"Misi opsional foto","deskripsi":"d","dimension":"karma","xp_reward":100,`+
			`"min_level":1,"aktif":true,"kewajiban_foto":"wajib"}`)
	if kode != http.StatusOK || hasil["kewajiban_foto"] != "wajib" {
		t.Fatalf("ubah mode misi = %d (%v)", kode, hasil)
	}
}

func TestResetProgresKeNilaiAwal(t *testing.T) {
	pool := siapkanBasisDataUji(t)
	ctx := context.Background()
	h := &Handler{Q: dbgen.New(pool), notifikasi: newHubNotifikasi()}
	app := aplikasiUji(h)

	adminID := buatPenggunaUji(t, pool, "adminreset", "admin", 5, 0)
	penggunaID := buatPenggunaUji(t, pool, "penggunareset", "user", 10, 99999)

	// Keadaan "sudah jauh": statistik tinggi, bakat dimiliki, jatah tukar
	// habis, rentetan berjalan, tutorial selesai.
	if _, err := pool.Exec(ctx, `
		UPDATE arutha_user SET streak = 30, last_active = CURRENT_DATE,
			tutorial_at = now(), reroll_bakat = 0, onboarded_at = now()
		WHERE id = $1`, penggunaID); err != nil {
		t.Fatalf("siapkan pengguna: %v", err)
	}
	// Zodiak aries berdimensi raga (+3); q9 jiwa (+8), q10 ilmu (+4) di atas
	// dasar 35 => awal: jiwa 43, raga 38, harta 35, ilmu 39, karma 35.
	if _, err := pool.Exec(ctx, `
		INSERT INTO character_profile (user_id, jiwa, raga, harta, ilmu, karma, zodiac, archetype)
		VALUES ($1, 95, 96, 97, 98, 99, 'aries', 'INTJ')`, penggunaID); err != nil {
		t.Fatalf("buat profil: %v", err)
	}
	for q, a := range map[string]string{"q9": "jiwa", "q10": "ilmu"} {
		if _, err := pool.Exec(ctx, `
			INSERT INTO onboarding_answer (user_id, question_id, answer) VALUES ($1, $2, $3)`,
			penggunaID, q, a); err != nil {
			t.Fatalf("jawaban %s: %v", q, err)
		}
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO arutha_talent_roll (user_id, level, urutan, talent_id, rarity, aksi, decided_at)
		VALUES ($1, 2, 1, 'bakat-uji', 'rare', 'picked', now())`, penggunaID); err != nil {
		t.Fatalf("buat bakat: %v", err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO arutha_quest_log (user_id, title, type, status)
		VALUES ($1, 'misi lama', 'daily', 'claimed')`, penggunaID); err != nil {
		t.Fatalf("buat riwayat misi: %v", err)
	}

	keadaan := func() (xp, level, streak, reroll, bakat, misi int,
		dim [5]int, lastActive, tutorial bool) {
		err := pool.QueryRow(ctx, `
			SELECT u.xp, u.level, u.streak, u.reroll_bakat,
				(SELECT COUNT(*) FROM arutha_talent_roll t WHERE t.user_id = u.id),
				(SELECT COUNT(*) FROM arutha_quest_log q WHERE q.user_id = u.id),
				c.jiwa, c.raga, c.harta, c.ilmu, c.karma,
				u.last_active IS NOT NULL, u.tutorial_at IS NOT NULL
			FROM arutha_user u JOIN character_profile c ON c.user_id = u.id
			WHERE u.id = $1`, penggunaID).Scan(
			&xp, &level, &streak, &reroll, &bakat, &misi,
			&dim[0], &dim[1], &dim[2], &dim[3], &dim[4], &lastActive, &tutorial)
		if err != nil {
			t.Fatalf("baca keadaan: %v", err)
		}
		return
	}
	awal := [5]int{43, 38, 35, 39, 35}

	reset := func() {
		kode, hasil := panggil(t, app, http.MethodPost,
			"/admin/pengguna/"+penggunaID+"/reset", adminID, "admin",
			`{"konfirmasi":"penggunareset"}`)
		if kode != http.StatusOK {
			t.Fatalf("reset = %d (%v)", kode, hasil)
		}
	}

	// Non-admin tidak bisa me-reset.
	kode, _ := panggil(t, app, http.MethodPost,
		"/admin/pengguna/"+penggunaID+"/reset", penggunaID, "user",
		`{"konfirmasi":"penggunareset"}`)
	if kode != http.StatusForbidden {
		t.Fatalf("reset oleh non-admin = %d, mau 403", kode)
	}

	reset()
	xp, level, streak, reroll, bakat, misi, dim, lastActive, tutorial := keadaan()
	if xp != 0 || level != 1 || streak != 0 {
		t.Fatalf("sesudah reset xp=%d level=%d streak=%d, mau 0/1/0", xp, level, streak)
	}
	if dim != awal {
		t.Fatalf("dimensi sesudah reset = %v, mau nilai awal %v (bukan 50 semua)", dim, awal)
	}
	if bakat != 0 || misi != 0 {
		t.Fatalf("bakat/riwayat tidak ter-reset: bakat=%d misi=%d", bakat, misi)
	}
	if reroll != 1 {
		t.Fatalf("jatah tukar bakat = %d, mau jatah awal 1", reroll)
	}
	if lastActive || tutorial {
		t.Fatalf("last_active/tutorial_at harus kosong sesudah reset")
	}

	// Reset berulang tidak menaikkan apa pun: angka yang sama persis.
	reset()
	_, _, _, reroll, bakat, _, dim, _, _ = keadaan()
	if dim != awal || reroll != 1 || bakat != 0 {
		t.Fatalf("reset kedua mengubah keadaan: dim=%v reroll=%d bakat=%d", dim, reroll, bakat)
	}
}

func TestGantiPeganganSekaliSeminggu(t *testing.T) {
	pool := siapkanBasisDataUji(t)
	ctx := context.Background()
	h := &Handler{Q: dbgen.New(pool), notifikasi: newHubNotifikasi()}
	app := aplikasiUji(h)

	penggunaID := buatPenggunaUji(t, pool, "peganganawal", "user", 1, 0)
	if _, err := pool.Exec(ctx, `INSERT INTO character_profile (user_id) VALUES ($1)`, penggunaID); err != nil {
		t.Fatalf("buat profil: %v", err)
	}
	ganti := func(nama string) (int, map[string]any) {
		return panggil(t, app, http.MethodPatch, "/me", penggunaID, "user",
			`{"username":"`+nama+`"}`)
	}

	// Info awal: boleh ganti (belum pernah).
	kode, hasil := panggil(t, app, http.MethodGet, "/me", penggunaID, "user", "")
	if kode != http.StatusOK {
		t.Fatalf("GET /me = %d (%v)", kode, hasil)
	}
	info := hasil["username_change"].(map[string]any)
	if info["boleh_ganti"] != true || info["terakhir_ganti"] != nil {
		t.Fatalf("info pegangan awal salah: %v", info)
	}

	// Ganti pertama boleh.
	kode, hasil = ganti("peganganbaru")
	if kode != http.StatusOK || hasil["username"] != "peganganbaru" {
		t.Fatalf("ganti pertama = %d (%v)", kode, hasil)
	}
	info = hasil["username_change"].(map[string]any)
	if info["boleh_ganti"] != false || info["bisa_ganti_lagi_pada"] == nil {
		t.Fatalf("info sesudah ganti salah: %v", info)
	}

	// Ganti lagi sebelum 7 hari ditolak, pesannya menyebut kapan boleh lagi.
	kode, hasil = ganti("peganganlain")
	if kode != http.StatusTooManyRequests {
		t.Fatalf("ganti kedua <7 hari = %d, mau 429 (%v)", kode, hasil)
	}
	pesan := hasil["error"].(string)
	if !strings.Contains(pesan, "7 hari") || !strings.Contains(pesan, "bisa menggantinya lagi pada") {
		t.Fatalf("pesan penolakan tidak menyebut kapan boleh lagi: %q", pesan)
	}
	if hasil["username"] != "peganganbaru" {
		t.Fatalf("pegangan berubah walau ditolak: %v", hasil)
	}

	// Mengirim pegangan yang sama bukan pergantian: tetap berhasil.
	if kode, hasil := ganti("peganganbaru"); kode != http.StatusOK {
		t.Fatalf("kirim pegangan sama = %d (%v)", kode, hasil)
	}

	// Enam hari kemudian: masih ditolak.
	if _, err := pool.Exec(ctx, `
		UPDATE arutha_user SET username_changed_at = now() - interval '6 days'
		WHERE id = $1`, penggunaID); err != nil {
		t.Fatalf("geser waktu 6 hari: %v", err)
	}
	if kode, _ := ganti("peganganlain"); kode != http.StatusTooManyRequests {
		t.Fatalf("ganti pada hari ke-6 = %d, mau 429", kode)
	}

	// Sesudah 7 hari: boleh lagi, lalu terkunci lagi seminggu.
	if _, err := pool.Exec(ctx, `
		UPDATE arutha_user SET username_changed_at = now() - interval '7 days 1 minute'
		WHERE id = $1`, penggunaID); err != nil {
		t.Fatalf("geser waktu 7 hari: %v", err)
	}
	kode, hasil = ganti("peganganlain")
	if kode != http.StatusOK || hasil["username"] != "peganganlain" {
		t.Fatalf("ganti sesudah 7 hari = %d (%v)", kode, hasil)
	}
	if kode, _ := ganti("peganganawal"); kode != http.StatusTooManyRequests {
		t.Fatalf("ganti lagi sesudah jatah baru terpakai = %d, mau 429", kode)
	}
}
