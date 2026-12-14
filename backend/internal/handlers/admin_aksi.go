package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/aruthtale/arutha/backend/internal/content"
	"github.com/aruthtale/arutha/backend/internal/db"
	"github.com/aruthtale/arutha/backend/internal/models"
)

// ── Konsol admin: tindakan ────────────────────────────────
//
// Berkas ini memuat endpoint yang MENGUBAH data orang lain. Tiga aturan yang
// dipegang di sini:
//
//   * Setiap rute dijaga middleware.RequireAdmin(). Tidak ada pemeriksaan peran
//     di dalam handler — satu tempat, tidak bisa lupa di satu rute.
//
//   * Setiap tindakan meninggalkan jejak di arutha_admin_action. Tindakan di
//     sini tidak bisa dibatalkan, jadi harus ada catatan siapa melakukan apa
//     kepada siapa. Kegagalan mencatat TIDAK menggagalkan tindakannya: lebih
//     baik tindakan berhasil tanpa jejak daripada admin mengulanginya dan
//     menggandakan hadiahnya.
//
//   * Tindakan yang merusak menuntut admin mengetik ulang username sasaran.
//     Kesalahan termahal di konsol admin bukan salah nilai, melainkan salah
//     baris — dan itu tidak bisa dicegah oleh dialog "yakin?".
//
// Misi spesial dibuat admin dan DIVERIFIKASI admin. Tidak ada jalur AI yang
// menyentuh berkas ini.

const (
	batasCariPengguna    = 50
	batasAntreanTinjauan = 100
	batasRiwayatAdmin    = 40
	// xpMaksSekaliBeri menjaga salah ketik: 5000 bukan 500000.
	xpMaksSekaliBeri = 100_000
)

// ── Pembantu kecil ────────────────────────────────────────

// waktuRFC3339 menyamakan bentuk waktu di seluruh konsol admin. Zona waktu
// selalu UTC supaya jam yang dilihat admin tidak bergeser sendiri.
func waktuRFC3339(t pgtype.Timestamptz) any {
	if !t.Valid {
		return nil
	}
	return t.Time.UTC().Format(time.RFC3339)
}

func waktuRFC3339Opsional(t pgtype.Timestamptz) any {
	if !t.Valid {
		return nil
	}
	return t.Time.UTC().Format(time.RFC3339)
}

// teksOpsional mengubah string kosong menjadi NULL, bukan string kosong, supaya
// kolom yang memang "tidak diisi" tidak berisi "".
func teksOpsional(s string) pgtype.Text {
	s = strings.TrimSpace(s)
	return pgtype.Text{String: s, Valid: s != ""}
}

// idDariParam membaca parameter jalur dan mengubahnya menjadi UUID.
func idDariParam(c *fiber.Ctx, nama string) (pgtype.UUID, error) {
	raw := c.Params(nama)
	if raw == "" {
		return pgtype.UUID{}, fiber.NewError(fiber.StatusBadRequest, "id tidak ada pada jalur")
	}
	id, err := parseUUID(raw)
	if err != nil || !id.Valid {
		return pgtype.UUID{}, fiber.NewError(fiber.StatusBadRequest, "id tidak valid")
	}
	return id, nil
}

// catatTindakan menulis satu baris jejak tindakan admin.
func (h *Handler) catatTindakan(c *fiber.Ctx, aktor, sasaran pgtype.UUID, aksi string, detail map[string]any) {
	b, err := json.Marshal(detail)
	if err != nil {
		b = []byte("{}")
	}
	_ = h.Q.CatatTindakanAdmin(c.Context(), db.CatatTindakanAdminParams{
		ActorID:  aktor,
		TargetID: sasaran,
		Aksi:     aksi,
		Detail:   b,
	})
}

// cocokkanKonfirmasi memastikan admin mengetik username sasaran dengan benar.
func cocokkanKonfirmasi(diketik, username string) bool {
	return strings.EqualFold(strings.TrimSpace(diketik), strings.TrimSpace(username))
}

// beriTahuPengguna mengirim pemberitahuan ke kotak surat pengguna bahwa datanya
// baru diubah admin.
//
// Kegagalannya SENGAJA tidak menggagalkan tindakan — sama alasannya dengan
// catatTindakan. Tindakan admin sudah tersimpan saat fungsi ini dipanggil;
// menolaknya hanya karena surat pemberitahuan gagal dibuat berarti admin harus
// mengulang tindakan yang sudah berhasil, dan mengulang "tambah 50 XP" berarti
// memberi 50 XP dua kali. Lebih baik pengguna tidak menerima kabar daripada
// hadiahnya tergandakan. Bedanya dengan catatTindakan: yang ini menyangkut
// pengguna langsung, jadi kegagalannya dicatat ke log, bukan dibuang diam-diam.
func (h *Handler) beriTahuPengguna(c *fiber.Ctx, sasaran pgtype.UUID, judul, isi string) {
	err := h.Q.KirimNotifikasiAdmin(c.Context(), db.KirimNotifikasiAdminParams{
		PenggunaID: sasaran,
		Judul:      judul,
		Isi:        isi,
	})
	if err != nil {
		log.Printf("pemberitahuan admin ke %s gagal dikirim: %v", uuidString(sasaran), err)
		return
	}
	h.kabari(sasaran, notifikasi{Jenis: "mail"})
}

// pesanXP menyusun judul dan isi pemberitahuan untuk perubahan XP.
//
// Angka baru ikut ditulis supaya pengguna tidak perlu membuka halaman lain
// hanya untuk tahu XP-nya sekarang berapa.
func pesanXP(tambah int32, alasan string, xpBaru, levelBaru int32) (string, string) {
	naik := tambah > 0
	jumlah := tambah
	if !naik {
		jumlah = -tambah
	}

	kerja, judulKata := "menambahkan", "ditambah"
	if !naik {
		kerja, judulKata = "mengurangi", "dikurangi"
	}
	judul := fmt.Sprintf("XP kamu %s %d", judulKata, jumlah)

	var b strings.Builder
	fmt.Fprintf(&b, "Admin %s %d XP pada akunmu.", kerja, jumlah)
	if alasan != "" {
		fmt.Fprintf(&b, "\n\nAlasan dari admin: %s", alasan)
	}
	fmt.Fprintf(&b, "\n\nSekarang kamu punya %d XP (tingkat %d).", xpBaru, levelBaru)
	return judul, b.String()
}

// ── Pencarian & detail ────────────────────────────────────

// CariPenggunaAdmin — GET /admin/pengguna?cari=…&batas=…
func (h *Handler) CariPenggunaAdmin(c *fiber.Ctx) error {
	cari := strings.TrimSpace(c.Query("cari"))
	batas := int32(batasCariPengguna)
	if n, err := strconv.Atoi(c.Query("batas")); err == nil && n > 0 && n <= 200 {
		batas = int32(n)
	}

	baris, err := h.Q.CariPenggunaAdmin(c.Context(), db.CariPenggunaAdminParams{Cari: cari, Batas: batas})
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal mencari pengguna")
	}

	hasil := make([]fiber.Map, 0, len(baris))
	for _, p := range baris {
		hasil = append(hasil, fiber.Map{
			"id":               uuidString(p.ID),
			"username":         p.Username,
			"nama":             p.Nama,
			"email":            p.Email,
			"role":             p.Role,
			"level":            p.Level,
			"xp":               p.Xp,
			"streak":           p.Streak,
			"terakhir_aktif":   p.TerakhirAktif,
			"dibuat":           waktuRFC3339(p.CreatedAt),
			"sudah_perkenalan": p.SudahPerkenalan,
			"jiwa":             p.Jiwa,
			"raga":             p.Raga,
			"harta":            p.Harta,
			"ilmu":             p.Ilmu,
			"karma":            p.Karma,
		})
	}
	return c.JSON(fiber.Map{"pengguna": hasil, "cari": cari, "batas": batas})
}

// DetailPenggunaAdmin — GET /admin/pengguna/:id
func (h *Handler) DetailPenggunaAdmin(c *fiber.Ctx) error {
	id, err := idDariParam(c, "id")
	if err != nil {
		return err
	}
	p, err := h.Q.DetailPenggunaAdmin(c.Context(), id)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "akun tidak ditemukan")
	}
	return c.JSON(fiber.Map{"pengguna": fiber.Map{
		"id":               uuidString(p.ID),
		"username":         p.Username,
		"nama":             p.Nama,
		"email":            p.Email,
		"role":             p.Role,
		"level":            p.Level,
		"xp":               p.Xp,
		"streak":           p.Streak,
		"terakhir_aktif":   p.TerakhirAktif,
		"dibuat":           waktuRFC3339(p.CreatedAt),
		"sudah_perkenalan": p.SudahPerkenalan,
		"jumlah_bakat":     p.JumlahBakat,
		"jumlah_misi":      p.JumlahMisi,
		"jumlah_surat":     p.JumlahSurat,
	}})
}

// ── Tindakan pada akun ────────────────────────────────────

// BeriXP — POST /admin/pengguna/:id/xp
//
// Nilai `tambah` boleh negatif untuk mengurangi. Level dihitung ulang dari XP
// hasil akhir supaya XP dan level yang tersimpan tidak pernah berselisih.
func (h *Handler) BeriXP(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	sasaran, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.BeriXPRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	if req.Tambah == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "jumlah XP tidak boleh nol")
	}
	if req.Tambah > xpMaksSekaliBeri || req.Tambah < -xpMaksSekaliBeri {
		return fiber.NewError(fiber.StatusBadRequest, "jumlah XP di luar batas yang masuk akal")
	}

	sebelum, err := h.Q.DetailPenggunaAdmin(c.Context(), sasaran)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "akun tidak ditemukan")
	}

	xpBaru := sebelum.Xp + req.Tambah
	if xpBaru < 0 {
		xpBaru = 0
	}
	levelBaru := levelForXP(xpBaru)

	sesudah, err := h.Q.SetXPAdmin(c.Context(), db.SetXPAdminParams{
		Xp:         xpBaru,
		Level:      levelBaru,
		PenggunaID: sasaran,
	})
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal menyimpan XP")
	}

	alasan := strings.TrimSpace(req.Alasan)

	h.catatTindakan(c, aktor, sasaran, "beri_xp", map[string]any{
		"tambah":        req.Tambah,
		"alasan":        alasan,
		"xp_sebelum":    sebelum.Xp,
		"xp_sesudah":    sesudah.Xp,
		"level_sebelum": sebelum.Level,
		"level_sesudah": sesudah.Level,
	})

	// Perubahan XP tanpa kabar membuat pengguna mengira ada yang rusak: angkanya
	// berubah sendiri tanpa penjelasan. Pemberitahuan ini yang menjelaskannya.
	judul, isi := pesanXP(req.Tambah, alasan, sesudah.Xp, sesudah.Level)
	h.beriTahuPengguna(c, sasaran, judul, isi)
	h.kabari(sasaran, notifikasi{Jenis: "xp", XP: sesudah.Xp, Level: sesudah.Level})

	return c.JSON(fiber.Map{
		"xp":         sesudah.Xp,
		"level":      sesudah.Level,
		"naik_level": sesudah.Level > sebelum.Level,
		"turun":      sesudah.Xp < sebelum.Xp,
	})
}

// BeriBakat — POST /admin/pengguna/:id/bakat
//
// Bakat pemberian admin ditandai sumber 'admin', jadi tidak memakai jatah
// undian gacha pengguna.
func (h *Handler) BeriBakat(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	sasaran, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.BeriBakatRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	req.TalentID = strings.TrimSpace(req.TalentID)
	if req.TalentID == "" {
		return fiber.NewError(fiber.StatusBadRequest, "bakat belum dipilih")
	}

	bakat, ok := content.TalentByID(req.TalentID)
	if !ok {
		return fiber.NewError(fiber.StatusBadRequest, "bakat tidak ada di katalog")
	}

	sebelum, err := h.Q.DetailPenggunaAdmin(c.Context(), sasaran)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "akun tidak ditemukan")
	}

	_, err = h.Q.BeriBakatAdmin(c.Context(), db.BeriBakatAdminParams{
		PenggunaID: sasaran,
		Level:      sebelum.Level,
		TalentID:   bakat.ID,
		Rarity:     bakat.Rarity,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return fiber.NewError(fiber.StatusConflict, "akun itu sudah memiliki bakat tersebut")
	}
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal memberi bakat")
	}

	h.catatTindakan(c, aktor, sasaran, "beri_bakat", map[string]any{
		"talent_id": bakat.ID,
		"nama":      bakat.Name,
		"rarity":    bakat.Rarity,
	})

	h.beriTahuPengguna(c, sasaran,
		fmt.Sprintf("Bakat baru: %s", bakat.Name),
		fmt.Sprintf("Admin memberimu bakat \"%s\" (%s) sebagai hadiah.\n\nLihat di halaman Bakat. Bakat ini tidak memakai jatah undianmu.",
			bakat.Name, bakat.Rarity))

	return c.JSON(fiber.Map{"talent_id": bakat.ID, "nama": bakat.Name, "rarity": bakat.Rarity})
}

// KirimSuratPengguna — POST /admin/pengguna/:id/surat
func (h *Handler) KirimSuratPengguna(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	sasaran, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.KirimSuratPenggunaRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	req.Judul = strings.TrimSpace(req.Judul)
	req.Isi = strings.TrimSpace(req.Isi)
	if req.Judul == "" || req.Isi == "" {
		return fiber.NewError(fiber.StatusBadRequest, "judul dan isi surat harus diisi")
	}
	if len([]rune(req.Judul)) > 120 || len([]rune(req.Isi)) > 4000 {
		return fiber.NewError(fiber.StatusBadRequest, "surat terlalu panjang")
	}

	if _, err := h.Q.KirimSuratAdmin(c.Context(), db.KirimSuratAdminParams{
		PenggunaID: sasaran,
		Judul:      req.Judul,
		Isi:        req.Isi,
	}); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal mengirim surat")
	}

	h.catatTindakan(c, aktor, sasaran, "kirim_surat", map[string]any{"judul": req.Judul})
	h.kabari(sasaran, notifikasi{Jenis: "mail"})
	return c.JSON(fiber.Map{"terkirim": true})
}

// ResetProgresPengguna — POST /admin/pengguna/:id/reset
func (h *Handler) ResetProgresPengguna(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	sasaran, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.KonfirmasiRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}

	sebelum, err := h.Q.DetailPenggunaAdmin(c.Context(), sasaran)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "akun tidak ditemukan")
	}
	if !cocokkanKonfirmasi(req.Konfirmasi, sebelum.Username) {
		return fiber.NewError(fiber.StatusBadRequest,
			"konfirmasi tidak cocok — ketik username akun itu persis untuk melanjutkan")
	}

	awal := h.dimensiAwalPengguna(c, sasaran)
	if err := h.Q.ResetProgresAdmin(c.Context(), db.ResetProgresAdminParams{
		PenggunaID: sasaran,
		Jiwa:       awal["jiwa"],
		Raga:       awal["raga"],
		Harta:      awal["harta"],
		Ilmu:       awal["ilmu"],
		Karma:      awal["karma"],
	}); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal mengatur ulang progres")
	}

	h.catatTindakan(c, aktor, sasaran, "reset_progres", map[string]any{
		"username":   sebelum.Username,
		"xp_sebelum": sebelum.Xp,
		"level":      sebelum.Level,
		"dimensi_awal": map[string]int32{
			"jiwa": awal["jiwa"], "raga": awal["raga"], "harta": awal["harta"],
			"ilmu": awal["ilmu"], "karma": awal["karma"],
		},
	})

	// Dikirim SESUDAH reset. ResetProgresAdmin membuang seluruh surat milik
	// pengguna, jadi baris ini harus ditulis setelahnya — kalau tidak, ia ikut
	// terhapus dan pengguna hanya melihat akunnya kosong tanpa penjelasan.
	h.beriTahuPengguna(c, sasaran,
		"Progres akunmu diatur ulang",
		"Admin mengatur ulang progres akunmu.\n\n"+
			"XP, tingkat, rentetan, lima dimensi, riwayat misi, dan undian bakat kembali ke titik awal. "+
			"Yang tetap: nama, email, kata sandi, tanggal lahir, jawaban perkenalan, arketipe, dan zodiakmu.\n\n"+
			"Kalau kamu merasa ini keliru, balas surat ini supaya admin bisa memeriksa.")

	return c.JSON(fiber.Map{
		"diatur_ulang": true,
		"xp":           0,
		"level":        1,
		"dimensi_awal": fiber.Map{
			"jiwa": awal["jiwa"], "raga": awal["raga"], "harta": awal["harta"],
			"ilmu": awal["ilmu"], "karma": awal["karma"],
		},
	})
}

// dimensiAwalPengguna menghitung lima dimensi AWAL akun ini — nilai yang
// sama dengan yang diterimanya sesudah perkenalan — untuk dipakai reset.
//
// Dulu reset menulis 50 untuk semua dimensi. Itu bug curang: 50 adalah batas
// MAKSIMUM statistik awal (clampDimensiAwal), sedangkan nilai awal sebenarnya
// berangkat dari dasar 35 lalu ditambah bonus jawaban/zodiak, jadi hampir
// semua akun awalnya di bawah 50 pada hampir semua dimensi. Reset ke 50
// berarti menghadiahkan statistik awal tertinggi, dan mengulang reset tidak
// pernah menurunkannya.
//
// Di sini nilainya dihitung ulang dari jawaban perkenalan yang tersimpan +
// zodiak profil memakai rumus cadangan onboarding yang sama
// (skorOnboarding). Jawaban dan zodiak adalah identitas yang memang tidak
// dibuang reset, jadi hitungan ini stabil: reset berulang menghasilkan
// angka yang sama persis, tidak pernah naik. Akun tanpa jawaban perkenalan
// (belum selesai onboarding) kembali ke dasar 35 semua dimensi.
func (h *Handler) dimensiAwalPengguna(c *fiber.Ctx, sasaran pgtype.UUID) map[string]int32 {
	jawaban := map[string]string{}
	if baris, err := h.Q.ListOnboardingAnswers(c.Context(), sasaran); err == nil {
		for _, a := range baris {
			jawaban[a.QuestionID] = a.Answer
		}
	}
	var zodiak content.Zodiac
	if profil, err := h.Q.GetCharacterProfile(c.Context(), sasaran); err == nil && profil.Zodiac.Valid {
		zodiak, _ = content.ZodiacByID(profil.Zodiac.String)
	}
	_, dimensi := skorOnboarding(zodiak, jawaban)
	return dimensi
}

// HapusPenggunaAdmin — DELETE /admin/pengguna/:id
func (h *Handler) HapusPenggunaAdmin(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	sasaran, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.KonfirmasiRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}

	sebelum, err := h.Q.DetailPenggunaAdmin(c.Context(), sasaran)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "akun tidak ditemukan")
	}
	if uuidString(aktor) == uuidString(sasaran) {
		return fiber.NewError(fiber.StatusBadRequest, "akun yang sedang dipakai tidak bisa dihapus")
	}
	if sebelum.Role == "admin" {
		return fiber.NewError(fiber.StatusBadRequest, "akun admin tidak dihapus dari konsol ini")
	}
	if !cocokkanKonfirmasi(req.Konfirmasi, sebelum.Username) {
		return fiber.NewError(fiber.StatusBadRequest,
			"konfirmasi tidak cocok — ketik username akun itu persis untuk melanjutkan")
	}

	if err := h.Q.HapusPenggunaAdmin(c.Context(), sasaran); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal menghapus akun")
	}

	// Jejak ditulis SESUDAH penghapusan. target_id sengaja tetap diisi walau
	// akunnya sudah tidak ada: kolomnya tidak berelasi, jadi catatannya bertahan
	// dan tetap bisa dibaca (nama pelaku & sasaran ditampilkan sebagai
	// "(akun dihapus)" bila barisnya sudah hilang).
	h.catatTindakan(c, aktor, sasaran, "hapus_akun", map[string]any{
		"username": sebelum.Username,
		"email":    sebelum.Email,
		"level":    sebelum.Level,
		"xp":       sebelum.Xp,
	})
	return c.JSON(fiber.Map{"dihapus": true})
}

// ── Misi spesial ──────────────────────────────────────────

// rapikanMisi memeriksa payload misi dan mengembalikan pesan galat bila tidak
// masuk akal. Daftar dimensi yang sah dipakai bersama dengan onboarding
// (dimensiSah di onboarding.go) supaya nama dimensinya tidak pernah bercabang.
func rapikanMisi(req *models.MisiSpesialRequest) error {
	req.Judul = strings.TrimSpace(req.Judul)
	req.Deskripsi = strings.TrimSpace(req.Deskripsi)
	req.Dimension = strings.ToLower(strings.TrimSpace(req.Dimension))
	req.KewajibanFoto = strings.ToLower(strings.TrimSpace(req.KewajibanFoto))
	if req.KewajibanFoto == "" {
		// Klien lama tidak mengirim field ini; perilaku lama (foto tidak
		// diminta, boleh dilampirkan) adalah "opsional".
		req.KewajibanFoto = "opsional"
	}

	if len([]rune(req.Judul)) < 4 {
		return fiber.NewError(fiber.StatusBadRequest, "judul misi minimal 4 huruf")
	}
	if len([]rune(req.Judul)) > 120 {
		return fiber.NewError(fiber.StatusBadRequest, "judul misi terlalu panjang")
	}
	if len([]rune(req.Deskripsi)) > 1000 {
		return fiber.NewError(fiber.StatusBadRequest, "deskripsi misi terlalu panjang")
	}
	if req.Dimension != "" {
		if _, ok := dimensiSah[req.Dimension]; !ok {
			return fiber.NewError(fiber.StatusBadRequest, "dimensi tidak dikenal")
		}
	}
	if req.XPReward < 0 || req.XPReward > 10_000 {
		return fiber.NewError(fiber.StatusBadRequest, "hadiah XP harus antara 0 dan 10000")
	}
	if req.MinLevel < 1 || req.MinLevel > 99 {
		return fiber.NewError(fiber.StatusBadRequest, "tingkat minimum harus antara 1 dan 99")
	}
	switch req.KewajibanFoto {
	case "wajib", "opsional", "tidak_perlu":
	default:
		return fiber.NewError(fiber.StatusBadRequest,
			"kewajiban foto harus 'wajib', 'opsional', atau 'tidak_perlu'")
	}
	return nil
}

// BuatMisiSpesial — POST /admin/misi-spesial
func (h *Handler) BuatMisiSpesial(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	var req models.MisiSpesialRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	if err := rapikanMisi(&req); err != nil {
		return err
	}

	misi, err := h.Q.BuatMisiSpesial(c.Context(), db.BuatMisiSpesialParams{
		Judul:         req.Judul,
		Deskripsi:     teksOpsional(req.Deskripsi),
		Dimension:     teksOpsional(req.Dimension),
		XpReward:      req.XPReward,
		MinLevel:      req.MinLevel,
		Aktif:         req.Aktif,
		KewajibanFoto: req.KewajibanFoto,
		DibuatOleh:    aktor,
	})
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal membuat misi")
	}

	h.catatTindakan(c, aktor, pgtype.UUID{}, "buat_misi", map[string]any{
		"misi_id":        uuidString(misi.ID),
		"judul":          req.Judul,
		"xp_reward":      req.XPReward,
		"kewajiban_foto": misi.KewajibanFoto,
	})
	return c.JSON(fiber.Map{"id": uuidString(misi.ID), "kewajiban_foto": misi.KewajibanFoto})
}

// UbahMisiSpesial — POST /admin/misi-spesial/:id
func (h *Handler) UbahMisiSpesial(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	misiID, err := idDariParam(c, "id")
	if err != nil {
		return err
	}
	var req models.MisiSpesialRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	if err := rapikanMisi(&req); err != nil {
		return err
	}

	misi, err := h.Q.UbahMisiSpesial(c.Context(), db.UbahMisiSpesialParams{
		Judul:         req.Judul,
		Deskripsi:     teksOpsional(req.Deskripsi),
		Dimension:     teksOpsional(req.Dimension),
		XpReward:      req.XPReward,
		MinLevel:      req.MinLevel,
		Aktif:         req.Aktif,
		KewajibanFoto: req.KewajibanFoto,
		MisiID:        misiID,
	})
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "misi tidak ditemukan")
	}

	h.catatTindakan(c, aktor, pgtype.UUID{}, "ubah_misi", map[string]any{
		"misi_id":        uuidString(misi.ID),
		"judul":          req.Judul,
		"aktif":          misi.IsActive,
		"kewajiban_foto": misi.KewajibanFoto,
	})
	return c.JSON(fiber.Map{
		"id": uuidString(misi.ID), "aktif": misi.IsActive,
		"kewajiban_foto": misi.KewajibanFoto,
	})
}

// HapusMisiSpesial — DELETE /admin/misi-spesial/:id
//
// Pengajuan yang sudah masuk ikut terhapus (ON DELETE CASCADE). Karena itu
// jawabannya menyebut berapa pengajuan yang ikut hilang — admin berhak tahu
// sebelum menyesal.
func (h *Handler) HapusMisiSpesial(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	misiID, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	if err := h.Q.HapusMisiSpesial(c.Context(), misiID); err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal menghapus misi")
	}
	h.catatTindakan(c, aktor, pgtype.UUID{}, "hapus_misi", map[string]any{"misi_id": uuidString(misiID)})
	return c.JSON(fiber.Map{"dihapus": true})
}

// DaftarMisiSpesial — GET /admin/misi-spesial
func (h *Handler) DaftarMisiSpesial(c *fiber.Ctx) error {
	baris, err := h.Q.DaftarMisiSpesial(c.Context())
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal membaca daftar misi")
	}
	hasil := make([]fiber.Map, 0, len(baris))
	for _, g := range baris {
		hasil = append(hasil, fiber.Map{
			"id":             uuidString(g.ID),
			"judul":          g.Title,
			"deskripsi":      g.Deskripsi,
			"dimension":      g.Dimension,
			"xp_reward":      g.XpReward,
			"min_level":      g.MinLevel,
			"aktif":          g.IsActive,
			"kewajiban_foto": g.KewajibanFoto,
			"dibuat":         waktuRFC3339(g.CreatedAt),
			"menunggu":       g.Menunggu,
			"disetujui":      g.Disetujui,
		})
	}
	return c.JSON(fiber.Map{"misi": hasil})
}

// ── Antrean pengajuan (ACC manual oleh admin) ─────────────

// DaftarPengajuanSpesial — GET /admin/pengajuan?saring=pending
func (h *Handler) DaftarPengajuanSpesial(c *fiber.Ctx) error {
	saring := strings.TrimSpace(c.Query("saring"))
	if saring != "" && saring != "pending" && saring != "approved" && saring != "rejected" {
		return fiber.NewError(fiber.StatusBadRequest, "penyaring tidak dikenal")
	}

	baris, err := h.Q.DaftarPengajuanSpesial(c.Context(), db.DaftarPengajuanSpesialParams{
		Saring: saring,
		Batas:  batasAntreanTinjauan,
	})
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal membaca antrean pengajuan")
	}

	hasil := make([]fiber.Map, 0, len(baris))
	for _, s := range baris {
		hasil = append(hasil, fiber.Map{
			"id":              uuidString(s.ID),
			"status":          s.Status,
			"bukti":           s.Bukti,
			"foto_bukti":      s.FotoBukti,
			"proof_image_url": s.FotoBukti,
			"dikirim":         waktuRFC3339(s.CreatedAt),
			"diputus":         waktuRFC3339Opsional(s.ReviewedAt),
			"catatan_admin":   s.CatatanAdmin,
			"xp_awarded":      s.XpAwarded,
			"user_id":         uuidString(s.UserID),
			"username":        s.Username,
			"nama":            s.Nama,
			"level_pengguna":  s.LevelPengguna,
			"misi_id":         uuidString(s.QuestID),
			"judul_misi":      s.JudulMisi,
			"hadiah_misi":     s.HadiahMisi,
			"dimension":       s.Dimension,
			"min_level_misi":  s.MinLevelMisi,
			"kewajiban_foto":  s.KewajibanFoto,
		})
	}
	return c.JSON(fiber.Map{"pengajuan": hasil, "saring": saring})
}

// PutuskanPengajuan — POST /admin/pengajuan/:id
//
// Inilah satu-satunya jalan sebuah pengajuan berubah status, dan hanya admin
// yang bisa memanggilnya: rutenya dijaga middleware.RequireAdmin, lalu peran
// aktor diperiksa ULANG dari basis data di sini — klaim peran di token bisa
// basi (akun yang baru diturunkan dari admin masih memegang token lama),
// sedangkan keputusan ini mencairkan XP orang lain. Pengguna biasa tidak
// punya jalan menyetujui pengajuannya sendiri lewat API.
//
// Hadiahnya dibaca dari misi, bukan dari badan permintaan, dan keputusan +
// XP + dimensi ditulis dalam satu pernyataan SQL (lihat PutuskanPengajuan di
// queries/admin_aksi.sql), jadi XP cair tepat satu kali dan hanya sesudah
// admin menyetujui. Penolakan tidak mencairkan apa pun.
//
// Idempoten: mengulang keputusan yang SAMA (klik ganda, jaringan putus lalu
// dicoba lagi, dua admin bersamaan) mengembalikan hasil keputusan pertama
// tanpa memberi XP kedua kali. Keputusan yang BERLAWANAN sesudah diputus
// ditolak 409 — status akhir tidak bisa dibalik dari endpoint ini.
func (h *Handler) PutuskanPengajuan(c *fiber.Ctx) error {
	aktor, err := currentUserID(c)
	if err != nil {
		return err
	}
	pengajuanID, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	// Otorisasi dari basis data, bukan hanya klaim token.
	akunAktor, err := h.Q.GetUserByID(c.Context(), aktor)
	if err != nil || akunAktor.Role != "admin" {
		return fiber.NewError(fiber.StatusForbidden, "akses khusus admin")
	}

	var req models.PutuskanPengajuanRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	req.Status = strings.ToLower(strings.TrimSpace(req.Status))
	if req.Status != "approved" && req.Status != "rejected" {
		return fiber.NewError(fiber.StatusBadRequest, "keputusan harus 'approved' atau 'rejected'")
	}
	req.Catatan = strings.TrimSpace(req.Catatan)
	if len([]rune(req.Catatan)) > 1000 {
		return fiber.NewError(fiber.StatusBadRequest, "catatan terlalu panjang")
	}

	// Keadaan sekarang, untuk membedakan "belum ada", "sudah diputus dengan
	// keputusan yang sama" (idempoten), dan "sudah diputus berlawanan" (409).
	// Pemeriksaan ini bukan penjaga hadiahnya — penjaganya WHERE
	// status = 'pending' di kueri keputusan — jadi perlombaan tetap aman.
	sekarang, err := h.Q.HadiahPengajuan(c.Context(), pengajuanID)
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "pengajuan tidak ditemukan")
	}
	if sekarang.Status != "pending" {
		return hasilKeputusanLama(c, sekarang.Status, sekarang.XpAwarded, req.Status)
	}

	diputus, err := h.Q.PutuskanPengajuan(c.Context(), db.PutuskanPengajuanParams{
		Status:      req.Status,
		Catatan:     teksOpsional(req.Catatan),
		ReviewedBy:  aktor,
		PengajuanID: pengajuanID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		// Admin lain memutus di antara pemeriksaan dan penulisan di atas.
		// Baca ulang keadaannya: keputusan yang sama berarti permintaan ini
		// adalah pengulangan (idempoten), yang berlawanan berarti 409.
		terbaru, e := h.Q.HadiahPengajuan(c.Context(), pengajuanID)
		if e != nil {
			return fiber.NewError(fiber.StatusNotFound, "pengajuan tidak ditemukan")
		}
		return hasilKeputusanLama(c, terbaru.Status, terbaru.XpAwarded, req.Status)
	}
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal menyimpan keputusan")
	}

	h.catatTindakan(c, aktor, diputus.UserID, "putus_pengajuan", map[string]any{
		"pengajuan_id": uuidString(diputus.ID),
		"misi":         diputus.JudulMisi,
		"keputusan":    req.Status,
		"xp_diberikan": diputus.XpAwarded,
		"catatan":      req.Catatan,
	})

	// Kabari pengguna hasilnya. Kegagalan surat tidak menggagalkan keputusan
	// (lihat beriTahuPengguna): keputusan dan XP-nya sudah tersimpan atomik,
	// dan statusnya tetap terlihat di daftar misi spesial pengguna.
	if req.Status == "approved" {
		isi := fmt.Sprintf("Admin menyetujui bukti kamu untuk misi spesial \"%s\".", diputus.JudulMisi)
		if diputus.XpAwarded > 0 {
			isi += fmt.Sprintf("\n\n%d XP sudah masuk ke akunmu. Sekarang kamu punya %d XP (tingkat %d).",
				diputus.XpAwarded, diputus.XpPengguna, diputus.LevelPengguna)
		}
		if req.Catatan != "" {
			isi += "\n\nCatatan dari admin: " + req.Catatan
		}
		h.beriTahuPengguna(c, diputus.UserID, "Misi spesial disetujui", isi)
		h.kabari(diputus.UserID, notifikasi{Jenis: "xp", XP: diputus.XpPengguna, Level: diputus.LevelPengguna})
	} else {
		isi := fmt.Sprintf("Admin belum bisa menyetujui bukti kamu untuk misi spesial \"%s\", jadi XP-nya belum cair.", diputus.JudulMisi)
		if req.Catatan != "" {
			isi += "\n\nCatatan dari admin: " + req.Catatan
		}
		isi += "\n\nKamu boleh mengirim bukti lagi untuk misi ini dengan penjelasan yang lebih jelas."
		h.beriTahuPengguna(c, diputus.UserID, "Misi spesial belum disetujui", isi)
	}

	return c.JSON(fiber.Map{
		"status":        req.Status,
		"xp_diberikan":  diputus.XpAwarded,
		"pengajuan_id":  uuidString(diputus.ID),
		"sudah_diputus": false,
		"user":          fiber.Map{"xp": diputus.XpPengguna, "level": diputus.LevelPengguna},
	})
}

// hasilKeputusanLama menjawab pengulangan keputusan atas pengajuan yang
// sudah diputus: keputusan yang sama dikembalikan apa adanya (idempoten,
// tanpa XP kedua), keputusan yang berlawanan ditolak 409.
func hasilKeputusanLama(c *fiber.Ctx, statusTersimpan string, xpAwarded int32, statusDiminta string) error {
	if statusTersimpan != statusDiminta {
		return fiber.NewError(fiber.StatusConflict, "pengajuan itu sudah diputus sebelumnya")
	}
	// Bentuk jawabannya sama seperti keputusan pertama; yang membedakan hanya
	// penanda sudah_diputus. XP yang dilaporkan adalah yang benar-benar cair
	// pada keputusan pertama (0 untuk penolakan).
	return c.JSON(fiber.Map{
		"status":        statusTersimpan,
		"xp_diberikan":  xpAwarded,
		"sudah_diputus": true,
	})
}

// RiwayatTindakan — GET /admin/riwayat
func (h *Handler) RiwayatTindakan(c *fiber.Ctx) error {
	baris, err := h.Q.RiwayatTindakanAdmin(c.Context(), batasRiwayatAdmin)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal membaca riwayat tindakan")
	}
	hasil := make([]fiber.Map, 0, len(baris))
	for _, a := range baris {
		var detail map[string]any
		if err := json.Unmarshal(a.Detail, &detail); err != nil {
			detail = map[string]any{}
		}
		hasil = append(hasil, fiber.Map{
			"id":      uuidString(a.ID),
			"aksi":    a.Aksi,
			"detail":  detail,
			"waktu":   waktuRFC3339(a.CreatedAt),
			"pelaku":  a.Pelaku,
			"sasaran": a.Sasaran,
		})
	}
	return c.JSON(fiber.Map{"riwayat": hasil})
}

// ── Sisi pengguna: misi spesial ───────────────────────────

// MisiSpesialSaya — GET /misi-spesial
//
// SEMUA misi spesial yang aktif dikirim, termasuk yang syarat levelnya
// belum terpenuhi pengguna: misi seperti itu tampil terkunci (penanda
// `terkunci`, `memenuhi_level`, `min_level`, `level_pengguna`), bukan
// disembunyikan. Yang dikunci hanya pengiriman buktinya — dan itu dijaga
// server di AjukanMisiSpesial, bukan sekadar tombol nonaktif di antarmuka.
//
// `status_pengajuan` adalah keadaan pengajuan TERAKHIR pengguna untuk misi
// itu: "" belum pernah mengajukan, "pending" menunggu persetujuan admin,
// "approved" disetujui (XP sudah cair), "rejected" ditolak (boleh
// mengajukan ulang).
func (h *Handler) MisiSpesialSaya(c *fiber.Ctx) error {
	uid, err := currentUserID(c)
	if err != nil {
		return err
	}

	baris, err := h.Q.MisiSpesialUntukPengguna(c.Context(), uid)
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal membaca misi spesial")
	}

	hasil := make([]fiber.Map, 0, len(baris))
	levelPengguna := int32(0)
	for _, g := range baris {
		levelPengguna = g.LevelPengguna
		hasil = append(hasil, fiber.Map{
			"id":               uuidString(g.ID),
			"judul":            g.Title,
			"deskripsi":        g.Deskripsi,
			"dimension":        g.Dimension,
			"xp_reward":        g.XpReward,
			"min_level":        g.MinLevel,
			"kewajiban_foto":   g.KewajibanFoto,
			"aktif":            true,
			"terkunci":         g.Terkunci,
			"memenuhi_level":   !g.Terkunci,
			"level_pengguna":   g.LevelPengguna,
			"pengajuan_id":     uuidString(g.PengajuanID),
			"status_pengajuan": g.StatusPengajuan,
			"catatan_admin":    g.CatatanAdmin,
			"xp_awarded":       g.XpAwarded,
			"diajukan_pada":    waktuRFC3339Opsional(g.DiajukanPada),
			"diputus_pada":     waktuRFC3339Opsional(g.DiputusPada),
			"foto_bukti":       g.FotoBukti,
			"proof_image_url":  g.FotoBukti,
		})
	}
	return c.JSON(fiber.Map{"misi": hasil, "level_pengguna": levelPengguna})
}

// AjukanMisiSpesial — POST /misi-spesial/:id/ajukan
//
// Mengirim bukti penyelesaian ke antrean tinjauan admin. Di sini TIDAK ada
// penilaian AI, TIDAK ada persetujuan otomatis, dan TIDAK ada XP yang cair:
// pengajuan lahir berstatus "pending" dan hanya admin yang bisa
// menyetujui/menolaknya dari panel admin (POST /admin/pengajuan/:id).
//
// Syaratnya dijaga server, bukan antarmuka: misi harus aktif dan level
// pengguna harus mencukupi (misi terkunci tidak bisa diajukan lewat API
// yang disunting sekalipun), tidak boleh ada pengajuan yang masih menunggu,
// dan misi yang sudah disetujui tidak bisa diajukan lagi. Sesudah ditolak,
// pengguna boleh mengirim bukti baru.
func (h *Handler) AjukanMisiSpesial(c *fiber.Ctx) error {
	uid, err := currentUserID(c)
	if err != nil {
		return err
	}
	misiID, err := idDariParam(c, "id")
	if err != nil {
		return err
	}

	var req models.AjukanMisiSpesialRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "data tidak valid")
	}
	bukti := strings.TrimSpace(req.Bukti)
	if bukti == "" {
		bukti = strings.TrimSpace(req.Proof)
	}
	if len([]rune(bukti)) < 10 {
		return fiber.NewError(fiber.StatusBadRequest, "tulis bukti minimal 10 huruf supaya admin bisa menilai")
	}
	if len([]rune(bukti)) > 2000 {
		return fiber.NewError(fiber.StatusBadRequest, "bukti terlalu panjang")
	}
	foto := strings.TrimSpace(req.FotoBukti)
	if foto == "" {
		foto = strings.TrimSpace(req.ProofImageURL)
	}
	if foto != "" {
		// Foto hanya boleh berasal dari endpoint unggah Arutha sendiri
		// (POST /uploads menghasilkan /uploads/<uuid>.<ext>). Alamat lain
		// ditolak supaya kolom foto tidak bisa dipakai menempelkan gambar
		// dari situs luar ke antrean admin.
		nama, ok := strings.CutPrefix(foto, "/uploads/")
		if !ok || !polaNamaGambar.MatchString(nama) {
			return fiber.NewError(fiber.StatusBadRequest, "alamat foto bukti tidak dikenal — unggah fotonya dulu")
		}
	}

	// Pemeriksaan awal hanya untuk pesan galat yang tepat; penjaga
	// sesungguhnya ada di WHERE kueri pengajuan, jadi dua permintaan yang
	// datang bersamaan tetap tidak bisa menembusnya.
	cek, err := h.Q.CekMisiSpesialPengajuan(c.Context(), db.CekMisiSpesialPengajuanParams{
		PenggunaID: uid,
		QuestID:    misiID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return fiber.NewError(fiber.StatusNotFound, "misi spesial tidak ditemukan")
	}
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal memeriksa misi spesial")
	}
	switch {
	case cek.KewajibanFoto == "wajib" && foto == "":
		return fiber.NewError(fiber.StatusBadRequest,
			"misi ini wajib foto bukti — lampirkan foto pengerjaanmu dulu, lalu ajukan lagi")
	case !cek.IsActive:
		return fiber.NewError(fiber.StatusConflict, "misi spesial ini sudah ditutup admin")
	case cek.LevelPengguna < cek.MinLevel:
		return fiber.NewError(fiber.StatusForbidden, fmt.Sprintf(
			"misi ini terkunci: butuh level %d, level kamu sekarang %d", cek.MinLevel, cek.LevelPengguna))
	case cek.AdaMenunggu:
		return fiber.NewError(fiber.StatusConflict, "kamu sudah mengajukan misi ini dan masih menunggu persetujuan admin")
	case cek.AdaDisetujui:
		return fiber.NewError(fiber.StatusConflict, "misi ini sudah disetujui admin dan hadiahnya sudah masuk")
	}

	terkirim, err := h.Q.AjukanMisiSpesial(c.Context(), db.AjukanMisiSpesialParams{
		QuestID:    misiID,
		PenggunaID: uid,
		Bukti:      teksOpsional(bukti),
		FotoBukti:  foto,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		// Syaratnya berubah di antara pemeriksaan dan penulisan (mis. tombol
		// ditekan dua kali, atau admin baru menutup misinya).
		return fiber.NewError(fiber.StatusConflict, "pengajuan tidak bisa dikirim sekarang — muat ulang daftar misi spesial")
	}
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal mengirim pengajuan")
	}

	return c.JSON(fiber.Map{
		"terkirim":         true,
		"menunggu":         true,
		"status":           terkirim.Status,
		"status_pengajuan": terkirim.Status,
		"pengajuan_id":     uuidString(terkirim.ID),
		"diajukan_pada":    waktuRFC3339(terkirim.CreatedAt),
		"kewajiban_foto":   cek.KewajibanFoto,
		"foto_bukti":       terkirim.FotoBukti,
		"proof_image_url":  terkirim.FotoBukti,
	})
}
