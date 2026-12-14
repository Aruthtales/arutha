package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/aruthtale/arutha/backend/internal/ai"
	"github.com/aruthtale/arutha/backend/internal/content"
	dbgen "github.com/aruthtale/arutha/backend/internal/db"
)

// penaltiDimensi adalah besar penurunan satu dimensi untuk misi harian yang
// terlewat. Dibuat kecil dan dibatasi satu kali per dimensi per hari supaya
// statistik bergerak dua arah tanpa terasa menghukum (keputusan #50).
const penaltiDimensi = 2

// statusKedaluwarsa adalah status misi harian yang tidak dikerjakan sampai
// harinya lewat.
const statusKedaluwarsa = "expired"

// misiTerlewat menandai misi harian yang masih berjalan padahal harinya sudah
// lewat menurut zona waktu Arutha.
func misiTerlewat(q dbgen.AruthaQuestLog, sekarang time.Time) bool {
	if q.Type != "daily" || q.Status != "active" || q.PenaltyApplied {
		return false
	}
	if !q.CreatedAt.Valid {
		return false
	}
	return content.NomorHari(sekarang) > content.NomorHari(q.CreatedAt.Time)
}

// penaltiMingguan dan penaltiBulanan adalah besar penurunan dimensi untuk misi
// berkala yang lewat tenggat. Lebih besar dari misi harian (2) karena misi ini
// disetujui dengan peringatan yang menyebut poinnya, jadi hukumannya harus
// sepadan dengan yang dijanjikan.
const (
	penaltiMingguan = 5
	penaltiBulanan  = 10
)

// sanksiUntuk — besar penurunan dimensi per jenis misi. Dipakai saat menyapu
// misi kedaluwarsa dan saat menulis kalimat konsekuensi misi baru, supaya
// janji di kartu dan potongan yang benar-benar terjadi selalu sama.
func sanksiUntuk(jenis string) int {
	switch jenis {
	case "weekly":
		return penaltiMingguan
	case "monthly":
		return penaltiBulanan
	default:
		return penaltiDimensi
	}
}

// tenggatMisiBerkala — batas waktu misi mingguan/bulanan. durasi_hari dipilih
// pengguna saat membuat misi bulanan; kalau kosong (misi lama atau mingguan),
// dipakai bawaan 7 dan 30 hari.
func tenggatMisiBerkala(q dbgen.AruthaQuestLog) (time.Time, bool) {
	if q.Type != "weekly" && q.Type != "monthly" {
		return time.Time{}, false
	}
	if !q.CreatedAt.Valid {
		return time.Time{}, false
	}
	hari := 30
	if q.Type == "weekly" {
		hari = 7
	}
	if q.DurasiHari.Valid {
		hari = int(q.DurasiHari.Int32)
	}
	return q.CreatedAt.Time.AddDate(0, 0, hari), true
}

// misiBerkalaTerlewat menandai misi mingguan/bulanan yang masih berjalan
// padahal tenggatnya sudah lewat.
func misiBerkalaTerlewat(q dbgen.AruthaQuestLog, sekarang time.Time) bool {
	if q.Status != "active" || q.PenaltyApplied {
		return false
	}
	tenggat, ok := tenggatMisiBerkala(q)
	return ok && sekarang.After(tenggat)
}

func adaMisiBerkalaTerlewat(quests []dbgen.AruthaQuestLog, sekarang time.Time) bool {
	for _, q := range quests {
		if misiBerkalaTerlewat(q, sekarang) {
			return true
		}
	}
	return false
}

// jumlahMisiHarianHariIni menghitung misi harian yang dibuat HARI INI menurut
// zona waktu Arutha.
//
// Dipakai untuk memutuskan apakah misi harian hari ini perlu disusun. Dihitung
// dari daftar yang sudah diambil, jadi jalur biasa tidak menambah perjalanan ke
// database. Misi tambahan dari penalti ikut terhitung — tidak masalah, karena
// yang diperiksa cuma "sudah cukup banyak belum", bukan asal-usulnya.
func jumlahMisiHarianHariIni(quests []dbgen.AruthaQuestLog, sekarang time.Time) int {
	jumlah := 0
	for _, q := range quests {
		if q.Type != "daily" || !q.CreatedAt.Valid {
			continue
		}
		if content.NomorHari(q.CreatedAt.Time) == content.NomorHari(sekarang) {
			jumlah++
		}
	}
	return jumlah
}

// adaMisiTerlewat memeriksa seluruh daftar lebih dulu, supaya sapuan hanya
// dijalankan saat benar-benar dibutuhkan.
func adaMisiTerlewat(quests []dbgen.AruthaQuestLog, sekarang time.Time) bool {
	for _, q := range quests {
		if misiTerlewat(q, sekarang) {
			return true
		}
	}
	return false
}

// buatMisiHarian menyusun misi harian untuk satu hari lalu menyimpannya.
//
// Isinya ditentukan lima nilai dimensi pengguna: yang paling rendah mendapat
// paling banyak misi (lihat content.MisiHarianHariIni). Benihnya gabungan
// nomor hari dan id pengguna, jadi daftarnya tetap sama sepanjang hari walau
// halaman dibuka berkali-kali, tetap berbeda antar pengguna, dan berganti
// besok. Seluruh daftar ditulis dalam SATU perjalanan ke database.
func (h *Handler) buatMisiHarian(ctx context.Context, id pgtype.UUID, sekarang time.Time) error {
	profil, err := h.Q.GetCharacterProfile(ctx, id)
	if err != nil {
		return fmt.Errorf("baca profil karakter: %w", err)
	}

	nilai := map[string]int{
		"jiwa":  int(profil.Jiwa),
		"raga":  int(profil.Raga),
		"harta": int(profil.Harta),
		"ilmu":  int(profil.Ilmu),
		"karma": int(profil.Karma),
	}

	benih := uint64(content.NomorHari(sekarang))
	for _, b := range id.Bytes {
		benih = benih*31 + uint64(b)
	}

	misi := content.MisiHarianHariIni(nilai, benih)
	if len(misi) == 0 {
		return nil
	}

	payload, err := json.Marshal(misi)
	if err != nil {
		return fmt.Errorf("susun misi harian: %w", err)
	}
	// Kolom `sumber` terisi 'starter' karena itulah bawaannya: batas kolomnya
	// (`CHECK sumber IN ('starter','ai','penalti')`) belum punya nilai khusus
	// untuk misi harian yang disusun server. Secara perilaku tidak ada bedanya —
	// misi ini diperlakukan sebagai misi harian biasa: kena penalti kalau
	// terlewat, dan tidak pernah berantai seperti misi tambahan. Kalau nanti
	// labelnya ingin dibedakan, tambahkan nilai 'harian' lewat migrasi.
	return h.Q.CreateQuestsBulk(ctx, dbgen.CreateQuestsBulkParams{UserID: id, Misi: payload})
}

// maksMisiTerlewatTerkirim adalah batas misi terlewat (expired) yang
// dikirim ke klien dalam satu daftar. Misi aktif, yang menunggu klaim, dan
// yang sudah diklaim selalu dikirim semua: angka DIKLAIM di dashboard
// dihitung dari daftar ini, jadi memotongnya akan membuat angka itu bohong.
// Yang dibatasi hanya expired, karena itulah yang ter-generate otomatis
// 8 per hari dan menumpuk tanpa tindakan pengguna.
const maksMisiTerlewatTerkirim = 30

// saringMisiUntukKlien membatasi misi terlewat lama yang dikembalikan ke klien.
//
// Daftar internal tetap diambil utuh lebih dulu karena sapuan kedaluwarsa,
// penalti, dan penyusunan misi harian hari ini bergantung padanya; yang
// dibatasi hanya yang DIKIRIM. Tanpa batas ini daftar tumbuh selamanya dan
// angka tab di klien ikut menggelembung oleh misi yang sudah berlalu.
// Urutan masukan terbaru-dulu (ORDER BY created_at DESC), jadi riwayat yang
// dipertahankan adalah yang paling baru.
func saringMisiUntukKlien(quests []dbgen.AruthaQuestLog) []dbgen.AruthaQuestLog {
	hasil := make([]dbgen.AruthaQuestLog, 0, len(quests))
	terlewat := 0
	for _, q := range quests {
		if q.Status == statusKedaluwarsa {
			terlewat++
			if terlewat > maksMisiTerlewatTerkirim {
				continue
			}
		}
		hasil = append(hasil, q)
	}
	return hasil
}

// questDTO adalah satu misi untuk daftar di layar, lengkap dengan ringkasan
// laporan hariannya (misi mingguan/bulanan dikerjakan bertahap).
type questDTO struct {
	dbgen.AruthaQuestLog
	JumlahLaporan   int    `json:"jumlah_laporan"`
	LaporHariIni    bool   `json:"lapor_hari_ini"`
	LaporanTerakhir string `json:"laporan_terakhir,omitempty"`
}

// ListQuests — daftar misi pengguna (bisa difilter ?type=daily|weekly|monthly|special).
func (h *Handler) ListQuests(c *fiber.Ctx) error {
	id, err := currentUserID(c)
	if err != nil {
		return err
	}
	qt := strings.ToLower(strings.TrimSpace(c.Query("type")))

	var quests []dbgen.AruthaQuestLog
	if qt == "" {
		quests, err = h.Q.ListQuestsByUser(c.Context(), id)
	} else {
		quests, err = h.Q.ListQuestsByUserAndType(c.Context(), dbgen.ListQuestsByUserAndTypeParams{UserID: id, Type: qt})
	}
	if err != nil {
		return fiber.NewError(fiber.StatusInternalServerError, "gagal mengambil misi")
	}

	// Klaim otomatis untuk misi yang sudah selesai tetapi hadiahnya belum
	// terklaim: sisa alur lama sebelum klaim otomatis, atau klaim otomatis
	// yang sempat gagal sesaat. Pemeriksaannya memakai data yang sudah
	// diambil, jadi jalur biasa tidak menambah perjalanan ke database.
	// Transisi statusnya atomik, jadi XP tetap masuk tepat satu kali.
	for _, menunggu := range misiMenungguHadiah(quests) {
		if _, err := h.klaimHadiah(c.Context(), id, menunggu.ID); err != nil {
			log.Printf("sapuan klaim otomatis misi %s gagal: %v", menunggu.ID, err)
			continue
		}
		for i := range quests {
			if quests[i].ID == menunggu.ID {
				quests[i].Status = "claimed"
			}
		}
	}

	// Misi harian yang terlewat ditandai kedaluwarsa, dimensinya diturunkan, dan
	// pengguna mendapat satu misi tambahan ringan (keputusan #50 dan #71).
	// Pemeriksaannya memakai data yang SUDAH diambil, jadi jalur biasa tidak
	// menambah perjalanan ke database sama sekali — sapuan hanya dijalankan
	// ketika memang ada misi harian yang terlewat.
	sekarang := content.TanggalHariIni()
	if adaMisiTerlewat(quests, sekarang) {
		hasil, err := h.Q.SapuMisiKedaluwarsa(c.Context(), dbgen.SapuMisiKedaluwarsaParams{
			UserID:   id,
			Penalti:  penaltiDimensi,
			Kandidat: []byte(content.KandidatMisiTambahan()),
			Hari:     content.Hari(sekarang),
		})
		if err != nil {
			log.Printf("sapu misi kedaluwarsa gagal: %v", err)
		} else {
			for i := range quests {
				if misiTerlewat(quests[i], sekarang) {
					quests[i].Status = statusKedaluwarsa
				}
			}
			// Misi tambahan baru saja dibuat dan belum ikut pada daftar yang
			// diambil tadi. Daftar diambil ulang SEKALI supaya misi itu
			// langsung terlihat pengguna, bukan baru muncul saat halaman
			// dibuka lagi. Ini hanya terjadi pada hari setelah misi terlewat.
			if hasil.MisiTambahan > 0 {
				log.Printf("misi tambahan diberikan kepada %s karena misi harian terlewat", id)
				if qt == "" {
					if lagi, e := h.Q.ListQuestsByUser(c.Context(), id); e == nil {
						quests = lagi
					}
				} else if lagi, e := h.Q.ListQuestsByUserAndType(c.Context(), dbgen.ListQuestsByUserAndTypeParams{UserID: id, Type: qt}); e == nil {
					quests = lagi
				}
			}
		}
	}

	// Misi mingguan/bulanan yang lewat tenggat ditandai gagal dan dimensinya
	// turun — sanksi yang dijanjikan di panel pembuat misi. Sama seperti sapuan
	// harian, pemeriksaannya memakai data yang sudah diambil, jadi jalur biasa
	// tidak menambah perjalanan ke database.
	if adaMisiBerkalaTerlewat(quests, sekarang) {
		hasil, err := h.Q.SapuMisiBerkala(c.Context(), dbgen.SapuMisiBerkalaParams{
			UserID:          id,
			PenaltiMingguan: penaltiMingguan,
			PenaltiBulanan:  penaltiBulanan,
		})
		if err != nil {
			log.Printf("sapu misi berkala gagal: %v", err)
		} else {
			log.Printf("%d misi berkala lewat tenggat, %d dimensi turun untuk %s",
				hasil.MisiKedaluwarsa, hasil.DimensiTerdampak, id)
			for i := range quests {
				if misiBerkalaTerlewat(quests[i], sekarang) {
					quests[i].Status = statusKedaluwarsa
				}
			}
		}
	}

	// Misi harian hari ini disusun server — lebih banyak untuk dimensi yang
	// paling rendah — lalu disimpan sekali untuk hari itu. Sebelumnya misi
	// harian hanya dibuat saat mendaftar, sehingga setelah harinya lewat
	// pengguna tidak punya satu pun misi harian yang bisa dikerjakan dan
	// semuanya cuma jadi riwayat.
	//
	// Pemeriksaannya memakai data yang SUDAH diambil, jadi jalur biasa tidak
	// menambah perjalanan ke database. Ambangnya `JumlahMisiHarian`: misi AI
	// (paling banyak tiga sehari) tidak cukup untuk melewatinya, jadi menekan
	// tombol AI lebih dulu tidak menghalangi misi harian hari itu ikut dibuat.
	if jumlahMisiHarianHariIni(quests, sekarang) < content.JumlahMisiHarian {
		if err := h.buatMisiHarian(c.Context(), id, sekarang); err != nil {
			log.Printf("gagal menyusun misi harian: %v", err)
		} else {
			// Daftar diambil ulang SEKALI supaya misi barunya langsung terlihat,
			// bukan baru muncul saat halaman dibuka lagi.
			log.Printf("misi harian hari ini disusun untuk %s", id)
			if qt == "" {
				if lagi, e := h.Q.ListQuestsByUser(c.Context(), id); e == nil {
					quests = lagi
				}
			} else if lagi, e := h.Q.ListQuestsByUserAndType(c.Context(), dbgen.ListQuestsByUserAndTypeParams{UserID: id, Type: qt}); e == nil {
				quests = lagi
			}
		}
	}

	// Ringkasan seluruh laporan pengguna diambil sekali, lalu ditempelkan ke
	// masing-masing misi — jadi daftar misi tetap hanya butuh satu perjalanan
	// tambahan ke database, bukan satu per misi.
	ringkas, err := h.Q.RingkasanLaporanPengguna(c.Context(), id)
	if err != nil {
		ringkas = nil
	}
	jumlahLaporan := make(map[string]int32, len(ringkas))
	terakhirLaporan := make(map[string]string, len(ringkas))
	for _, r := range ringkas {
		kunci := r.QuestID.String()
		jumlahLaporan[kunci] = r.Jumlah
		terakhirLaporan[kunci] = r.Terakhir
	}
	hariIni := content.TanggalHariIni().Format("2006-01-02")

	// Pemrosesan internal di atas memakai daftar utuh; yang dikirim ke klien
	// riwayatnya dibatasi supaya daftar tidak tumbuh tanpa akhir.
	terkirim := saringMisiUntukKlien(quests)
	hasil := make([]questDTO, 0, len(terkirim))
	for _, q := range terkirim {
		kunci := q.ID.String()
		hasil = append(hasil, questDTO{
			AruthaQuestLog:  q,
			JumlahLaporan:   int(jumlahLaporan[kunci]),
			LaporHariIni:    terakhirLaporan[kunci] == hariIni,
			LaporanTerakhir: terakhirLaporan[kunci],
		})
	}
	return c.JSON(fiber.Map{"quests": hasil})
}

// Batas panjang catatan bukti misi.
const (
	// minBukti sengaja cukup panjang untuk satu kalimat nyata, tetapi terlalu
	// pendek untuk lolos dengan tulisan seperti "ok" atau "sudah".
	minBukti = 15
	maxBukti = 1000
)

// completeRequest adalah isi POST /quests/:id/complete.
//
// `Proof` (catatan pengerjaan) WAJIB — misi tidak bisa ditandai selesai tanpa
// bukti. `ProofImageURL` opsional dan diisi dari hasil POST /uploads.
type completeRequest struct {
	Proof         string `json:"proof"`
	ProofImageURL string `json:"proof_image_url"`
}

// verdictBukti adalah hasil pemeriksaan bukti oleh Soul Arbiter.
type verdictBukti struct {
	Approved bool   `json:"approved"`
	Feedback string `json:"feedback"`
	Provider string `json:"provider"`
	// Sumber menandai siapa yang menilai: "ai" atau "aturan" (aturan lokal).
	Sumber string `json:"sumber"`
}

// CompleteQuest — tandai misi selesai setelah bukti pengerjaan dikirim.
//
// Catatan bukti bersifat WAJIB, dan Soul Arbiter membacanya lebih dulu:
//
//   - catatan masuk akal dan berhubungan dengan misi → misi selesai, XP penuh;
//   - catatan ngasal, karangan huruf, atau tidak berhubungan dengan misi →
//     misi TIDAK diselesaikan dan pengguna diminta menulis ulang. Inilah yang
//     membuat misi tidak bisa ditandai selesai tanpa benar-benar dikerjakan;
//   - ada foto yang tidak bisa diperiksa model penglihat → misi TIDAK
//     diselesaikan, karena foto yang tak terbaca tidak boleh lolos begitu saja
//     (foto memang opsional, jadi pengguna bisa mengirim ulang tanpa foto);
//   - misi mingguan/bulanan wajib punya laporan harian yang cukup lebih dulu;
//   - bukti teks yang kuat (nyambung + rinci) langsung selesai tanpa menunggu
//     AI; bukti meragukan dinilai AI dengan pagar waktu pendek;
//   - mesin AI sedang tidak bisa dihubungi → bukti teks kuat sudah selesai
//     lewat aturan lokal sebelum AI dipanggil, sedangkan bukti lemah yang
//     belum bisa dinilai ditolak sementara dan diminta mencoba lagi; XP
//     tidak cair untuk bukti yang belum terverifikasi. Tidak ada jalur yang
//     menggantung puluhan detik, dan tidak ada bukti diterima-dulu.
func (h *Handler) CompleteQuest(c *fiber.Ctx) error {
	id, err := currentUserID(c)
	if err != nil {
		return err
	}
	questID, err := parseUUID(c.Params("id"))
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "id misi tidak valid")
	}

	quest, err := h.Q.GetQuestByID(c.Context(), dbgen.GetQuestByIDParams{ID: questID, UserID: id})
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "misi tidak ditemukan")
	}
	if quest.Status != "active" {
		return fiber.NewError(fiber.StatusConflict, "misi ini sudah selesai atau sudah diklaim")
	}

	// Misi mingguan/bulanan dikerjakan bertahap: laporan harian harus cukup
	// dulu, jadi misi jangka panjang tidak bisa dituntaskan sekali duduk.
	if quest.MinLaporan > 0 {
		jumlah, err := h.Q.HitungLaporan(c.Context(), dbgen.HitungLaporanParams{
			QuestID: questID,
			UserID:  id,
		})
		if err == nil && jumlah < quest.MinLaporan {
			return fiber.NewError(fiber.StatusUnprocessableEntity, fmt.Sprintf(
				"Misi %s dikerjakan bertahap: kirim laporan harian dulu (%d dari %d hari). Setelah laporannya cukup, misi ini baru bisa diselesaikan.",
				labelJenis(quest.Type), jumlah, quest.MinLaporan))
		}
	}

	var in completeRequest
	_ = c.BodyParser(&in)
	proof := strings.TrimSpace(in.Proof)
	gambar := strings.TrimSpace(in.ProofImageURL)

	if len([]rune(proof)) < minBukti {
		return fiber.NewError(fiber.StatusBadRequest,
			"tulis dulu bukti pengerjaanmu (minimal 15 huruf) — misi baru bisa diselesaikan setelah ada bukti")
	}
	if len([]rune(proof)) > maxBukti {
		return fiber.NewError(fiber.StatusBadRequest, "bukti terlalu panjang (maksimal 1000 huruf)")
	}
	// Gambar hanya boleh berasal dari endpoint unggah milik Arutha sendiri.
	if gambar != "" && !strings.HasPrefix(gambar, "/uploads/") {
		return fiber.NewError(fiber.StatusBadRequest, "alamat gambar tidak valid")
	}

	// Penjaga pasti sebelum AI: catatan tempelan, tulisan asal-asalan, dan
	// bukti yang pernah dipakai di misi lain ditolak tanpa menunggu penilaian
	// model — aturannya pasti, jadi tidak bisa dibohongi.
	if ok, pesan := periksaBuktiWajar(proof, quest.Title, quest.Description.String); !ok {
		return tolakBukti(c, pesan)
	}
	if serupa, err := h.Q.CekBuktiSerupa(c.Context(), dbgen.CekBuktiSerupaParams{
		UserID: id,
		ID:     questID,
		Proof:  proof,
	}); err == nil && serupa {
		return tolakBukti(c, "Catatan ini sudah pernah kamu pakai untuk misi lain. Ceritakan pengerjaan misi ini dengan kalimatmu sendiri.")
	}

	verdict := h.periksaBukti(c.Context(), quest, proof, gambar)
	if !verdict.Approved {
		// Pesannya diambil dari penilaian Soul Arbiter supaya pengguna tahu
		// bagian mana yang belum meyakinkan dan misi tetap berjalan.
		pesan := verdict.Feedback
		if pesan == "" {
			pesan = "Catatanmu belum menggambarkan misinya. Ceritakan apa yang benar-benar kamu lakukan."
		}
		return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
			"error":   pesan,
			"verdict": verdict,
		})
	}

	q, err := h.Q.CompleteQuest(c.Context(), dbgen.CompleteQuestParams{
		ID:            questID,
		UserID:        id,
		Proof:         pgtype.Text{String: proof, Valid: true},
		ProofImageUrl: pgtype.Text{String: gambar, Valid: gambar != ""},
		ProofVerdict:  pgtype.Text{String: "approved", Valid: true},
		ProofFeedback: pgtype.Text{String: verdict.Feedback, Valid: verdict.Feedback != ""},
	})
	if err != nil {
		return fiber.NewError(fiber.StatusNotFound, "misi tidak ditemukan atau sudah selesai")
	}

	// Hadiah langsung diklaim otomatis: misi yang buktinya diterima tidak
	// perlu langkah tombol Klaim terpisah. Transisi status di klaimHadiah
	// atomik (completed → claimed), jadi XP tidak mungkin masuk dua kali
	// walau permintaan ini diulang atau jaringan putus di tengah. Bila
	// pemberian hadiahnya gagal sesaat, misi tetap "completed" dan sapuan
	// di ListQuests akan mengklaimnya pada pemuatan berikutnya — XP yang
	// sudah diperoleh tidak hilang.
	hadiah, err := h.klaimHadiah(c.Context(), id, questID)
	if err != nil {
		log.Printf("klaim otomatis misi %s gagal, menunggu sapuan: %v", questID, err)
		return c.JSON(fiber.Map{"quest": q, "verdict": verdict, "reward_pending": true})
	}
	q.Status = "claimed"
	return c.JSON(fiber.Map{
		"quest":        q,
		"verdict":      verdict,
		"user":         fiber.Map{"xp": hadiah.Xp, "level": hadiah.Level},
		"zodiac_bonus": fiber.Map{"xp": hadiah.BonusXP, "buff": hadiah.NamaBuff},
	})
}

// hadiahMisi adalah hasil pemberian hadiah satu misi.
type hadiahMisi struct {
	Klaim    dbgen.KlaimMisiLengkapRow
	Xp       int32
	Level    int32
	BonusXP  int32
	NamaBuff string
}

// klaimHadiah memberikan hadiah misi yang berstatus completed tepat satu kali.
//
// Pintunya adalah transisi status atomik di KlaimMisiLengkap
// (completed → claimed): hanya pemanggil yang memenangkan transisi itu yang
// lanjut menerapkan XP, jadi klaim otomatis, sapuan, dan tombol klaim lama
// tidak pernah menggandakan hadiah walau berjalan bersamaan.
func (h *Handler) klaimHadiah(ctx context.Context, userID, questID pgtype.UUID) (hadiahMisi, error) {
	k, err := h.Q.KlaimMisiLengkap(ctx, dbgen.KlaimMisiLengkapParams{
		ID:     questID,
		UserID: userID,
	})
	if err != nil {
		return hadiahMisi{}, err
	}

	// Buff rasi bintang: misi yang sejalan dengan zodiakmu memberi XP tambahan.
	bonusXP, namaBuff := buffZodiak(k.Zodiac, k.Dimension.String, k.XpReward)

	// Rumus level tetap satu sumber di Go, jadi level barunya dihitung di sini
	// dari XP yang terbaca, lalu dikirim sebagai nilai akhir ke database.
	xpBaru := k.UserXp.Int32 + k.XpReward + bonusXP

	terapkan, err := h.Q.TerapkanHadiahMisi(ctx, dbgen.TerapkanHadiahMisiParams{
		ID:      userID,
		Xp:      k.XpReward + bonusXP,
		Level:   levelForXP(xpBaru),
		Dimensi: k.Dimension.String,
	})
	if err != nil {
		return hadiahMisi{}, err
	}
	return hadiahMisi{Klaim: k, Xp: terapkan.Xp, Level: terapkan.Level, BonusXP: bonusXP, NamaBuff: namaBuff}, nil
}

// misiMenungguHadiah memilih misi yang sudah selesai tetapi hadiahnya belum
// terklaim — sisa alur lama sebelum klaim otomatis, atau klaim otomatis yang
// sempat gagal sesaat.
func misiMenungguHadiah(quests []dbgen.AruthaQuestLog) []dbgen.AruthaQuestLog {
	var hasil []dbgen.AruthaQuestLog
	for _, q := range quests {
		if q.Status == "completed" {
			hasil = append(hasil, q)
		}
	}
	return hasil
}

// tolakBukti mengembalikan penolakan bukti yang seragam, lengkap dengan
// penilaiannya, supaya pesan di layar dan data di server selalu sama.
func tolakBukti(c *fiber.Ctx, pesan string) error {
	return c.Status(fiber.StatusUnprocessableEntity).JSON(fiber.Map{
		"error": pesan,
		"verdict": verdictBukti{
			Approved: false,
			Feedback: pesan,
			Provider: "aturan",
			Sumber:   "aturan",
		},
	})
}

// Pagar waktu penilaian bukti oleh AI. Jauh lebih pendek dari pagar obrolan
// (AI_TOTAL_TIMEOUT, bawaan 35 detik) dan pagar penglihatan lama (40 detik):
// pengguna sedang menahan tombol "Selesaikan misi", jadi penilaian yang
// menggantung puluhan detik terasa seperti aplikasi macet. Bukti teks yang
// kuat tidak menunggu AI sama sekali (lihat analisisBukti); yang sampai ke
// sini hanya bukti meragukan dan bukti berfoto, dan keduanya diputus dalam
// hitungan detik — diterima, ditolak, atau diminta mencoba lagi.
var (
	batasNilaiBuktiTeks = 8 * time.Second
	batasNilaiBuktiFoto = 12 * time.Second
)

// periksaBukti menilai bukti penyelesaian misi secara berlapis, dari yang
// termurah dan terpasti ke yang paling mahal:
//
//  1. Penjaga pasti (analisisBukti) sudah menolak catatan tempelan, tulisan
//     asal-asalan, dan klaim generik sebelum sampai ke sini — tanpa AI.
//  2. Bukti teks yang KUAT (nyambung dengan misi + minimal dua jenis rincian
//     konkret) langsung diterima tanpa AI. Model bahasa hanya akan membaca
//     teks yang sama, jadi menunggu jawabannya tidak menambah kepastian —
//     dulu jalur inilah yang membuat penyelesaian misi menggantung 30+
//     detik, karena semua bukti, termasuk yang tanpa foto, dikirim ke jalur
//     penglihatan berbatas 40 detik yang hanya memakai penyedia penglihat.
//  3. Bukti teks yang meragukan dinilai AI lewat jalur teks biasa (semua
//     penyedia ikut balapan, bukan hanya yang bisa melihat gambar) dengan
//     pagar waktu pendek. Bukti berfoto dinilai penyedia penglihat, karena
//     fotonya harus benar-benar dilihat.
//  4. Bila AI tidak terjangkau atau jawabannya tidak terbaca, bukti yang
//     sampai ke sini ditolak sementara dan diminta mencoba lagi — berfoto
//     maupun teks lemah. Bukti teks kuat tidak pernah sampai ke sini karena
//     sudah diterima aturan lokal di langkah 2, jadi tidak ada lagi alasan
//     menerima-dulu bukti yang belum terverifikasi: gangguan AI tidak boleh
//     mencairkan XP. Tidak ada jalur yang menggantung, dan tidak ada jawaban
//     rusak yang otomatis meloloskan bukti.
func (h *Handler) periksaBukti(ctx context.Context, quest dbgen.AruthaQuestLog, proof, gambar string) verdictBukti {
	mulai := time.Now()
	analisis := analisisBukti(proof, quest.Title, quest.Description.String)
	adaFoto := gambar != ""

	// Catatan log hanya memuat sumber, penyedia, dan lama penilaian — tidak
	// pernah isi catatan bukti pengguna.
	selesai := func(v verdictBukti) verdictBukti {
		log.Printf("bukti dinilai: sumber=%s penyedia=%s foto=%v disetujui=%v lama=%s",
			v.Sumber, v.Provider, adaFoto, v.Approved, time.Since(mulai).Round(time.Millisecond))
		return v
	}

	if !analisis.lolos {
		return selesai(verdictBukti{Approved: false, Feedback: analisis.pesan, Provider: "aturan", Sumber: "aturan"})
	}

	// Jalur cepat: bukti teks kuat tidak menunggu AI.
	if !adaFoto && analisis.kuat {
		return selesai(verdictBukti{
			Approved: true,
			Feedback: "Bukti diterima. Kerja bagus, lanjutkan ritmenya.",
			Provider: "aturan",
			Sumber:   "aturan",
		})
	}

	batas := batasNilaiBuktiTeks
	if adaFoto {
		batas = batasNilaiBuktiFoto
	}
	req := ai.Request{
		System: ai.PromptVerify,
		Messages: []ai.Message{{
			Role:    ai.RoleUser,
			Content: ai.VerifyPrompt(quest.Type, quest.Title, quest.Description.String, proof, adaFoto),
		}},
		// Jawabannya hanya JSON pendek dengan feedback maksimal 200 huruf;
		// batas token yang longgar hanya memberi model ruang bertele-tele.
		MaxTokens:   160,
		Temperature: 0.2,
		JSON:        true,
		// Teks cadangan saat semua penyedia gagal harus menolak, bukan
		// menerima: jawaban cadangan tidak pernah boleh mencairkan XP, bahkan
		// bila penanda Fallback-nya entah bagaimana hilang di tengah jalan.
		Fallback:   `{"approved":false,"image_match":false,"feedback":"Penilai buktinya lagi nggak bisa dipanggil. Coba lagi sebentar lagi, ya."}`,
		BatasWaktu: batas,
	}

	if adaFoto {
		part, err := h.bacaGambarBukti(ctx, gambar)
		if err != nil {
			// Foto dilampirkan tetapi tidak terbaca: bukti TIDAK dinilai dari
			// catatan saja, karena foto yang tak terperiksa adalah celah
			// "kirim foto apa saja". Foto memang opsional, jadi pengguna bisa
			// mengirim ulang tanpa foto.
			log.Printf("bukti: foto tidak bisa dibaca (%v) — bukti diminta dikirim ulang", err)
			return selesai(verdictBukti{
				Approved: false,
				Feedback: "Fotonya belum bisa aku baca, jadi bukti ini belum bisa aku terima. Unggah ulang fotonya, atau kirim ulang tanpa foto.",
				Provider: "aturan",
				Sumber:   "aturan",
			})
		}
		req.Images = []ai.ImagePart{part}
	}

	var resp ai.Response
	if h.AI != nil {
		if adaFoto {
			resp, _ = h.AI.GenerateVision(ctx, req)
		} else {
			// Tanpa foto, semua penyedia boleh ikut balapan — membatasi ke
			// penyedia penglihat hanya membuang penyedia tercepat.
			resp, _ = h.AI.Generate(ctx, req)
		}
	} else {
		resp = ai.Response{Fallback: true, Provider: "bawaan"}
	}

	// Jawaban AI harus terbaca sebagai JSON dengan kolom approved yang jelas.
	// Jawaban rusak/kosong diperlakukan sama seperti AI tidak terjangkau,
	// bukan otomatis meloloskan bukti.
	parsed := struct {
		Approved   *bool  `json:"approved"`
		ImageMatch *bool  `json:"image_match"`
		Feedback   string `json:"feedback"`
	}{}
	terbaca := false
	if !resp.Fallback {
		if raw := extractJSON(resp.Text); raw != "" {
			if err := json.Unmarshal([]byte(raw), &parsed); err == nil && parsed.Approved != nil {
				terbaca = true
			}
		}
	}

	if !terbaca {
		if adaFoto {
			// Foto tidak bisa diperiksa mata model. Bukti berfoto TIDAK boleh
			// lolos tanpa diperiksa — di situlah celah "kirim foto yang tidak
			// ada hubungannya dengan misi" pernah terjadi.
			return selesai(verdictBukti{
				Approved: false,
				Feedback: "Fotonya belum bisa aku periksa sekarang, jadi bukti ini belum bisa aku terima. Coba kirim ulang tanpa foto, atau balik lagi beberapa saat lagi.",
				Provider: "aturan",
				Sumber:   "aturan",
			})
		}
		// Bukti teks lemah yang belum bisa dipastikan karena AI mati: misi
		// tetap berjalan, XP tidak cair, dan pengguna diminta mencoba lagi —
		// bukan dituduh berbohong dan bukan pula diterima dulu. Bukti yang
		// secara lokal sudah kuat tidak pernah sampai ke cabang ini.
		return selesai(verdictBukti{
			Approved: false,
			Feedback: "Penilai buktinya lagi nggak bisa dipanggil, jadi catatanmu belum bisa kupastikan nyambung sama misinya dan XP-nya belum cair. Coba lagi sebentar lagi, ya.",
			Provider: "aturan",
			Sumber:   "aturan",
		})
	}

	out := verdictBukti{Provider: resp.Provider, Sumber: "ai"}

	// Foto yang jelas tidak berhubungan dengan misi membuat bukti ditolak,
	// walau catatannya terdengar meyakinkan. Kolom image_match yang hilang
	// pada bukti berfoto berarti foto belum terverifikasi, jadi ditolak juga.
	if adaFoto && (parsed.ImageMatch == nil || !*parsed.ImageMatch) {
		out.Approved = false
		out.Feedback = "Fotonya kayaknya belum nyambung sama misi ini. Kirim foto yang benar-benar nunjukin kamu lagi ngerjain misinya."
		return selesai(out)
	}

	out.Approved = *parsed.Approved
	out.Feedback = truncateRunes(strings.TrimSpace(parsed.Feedback), 240)
	if out.Feedback == "" {
		if out.Approved {
			out.Feedback = "Bukti diterima. Lanjut, ya."
		} else {
			out.Feedback = "Catatanmu belum menggambarkan misinya. Ceritakan apa yang benar-benar kamu lakukan."
		}
	}
	return selesai(out)
}

// ClaimQuest — klaim hadiah XP misi yang sudah selesai.
//
// Jalur cadangan: sejak klaim otomatis, hadiah diberikan langsung saat misi
// selesai dan misi lama disapu di ListQuests. Endpoint ini tetap ada untuk
// misi yang hadiahnya sempat tertunda, dan pintunya sama (klaimHadiah),
// jadi tidak ada jalan menggandakan XP.
func (h *Handler) ClaimQuest(c *fiber.Ctx) error {
	id, err := currentUserID(c)
	if err != nil {
		return err
	}
	questID, err := parseUUID(c.Params("id"))
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "id misi tidak valid")
	}

	hadiah, err := h.klaimHadiah(c.Context(), id, questID)
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "misi belum selesai atau sudah diklaim")
	}
	k := hadiah.Klaim

	return c.JSON(fiber.Map{
		"quest": fiber.Map{
			"id":              uuidString(k.ID),
			"user_id":         uuidString(k.UserID),
			"title":           k.Title,
			"description":     k.Description.String,
			"type":            k.Type,
			"dimension":       k.Dimension.String,
			"xp_reward":       k.XpReward,
			"status":          k.Status,
			"completed_at":    k.CompletedAt,
			"created_at":      k.CreatedAt,
			"proof":           k.Proof.String,
			"proof_image_url": k.ProofImageUrl.String,
			"proof_verdict":   k.ProofVerdict.String,
			"proof_feedback":  k.ProofFeedback.String,
		},
		"user": fiber.Map{"xp": hadiah.Xp, "level": hadiah.Level},
		"zodiac_bonus": fiber.Map{
			"xp":   hadiah.BonusXP,
			"buff": hadiah.NamaBuff,
		},
	})
}

// buffZodiak menghitung XP tambahan dari rasi bintang pengguna.
//
// Buff berlaku hanya bila dimensi misi sama dengan dimensi rasi bintang
// (mis. Leo → KARMA, Cancer → JIWA). Tanpa rasi bintang, tidak ada tambahan.
func buffZodiak(zodiac pgtype.Text, dimension string, xpDasar int32) (int32, string) {
	if dimension == "" || xpDasar <= 0 || !zodiac.Valid {
		return 0, ""
	}
	z, ok := content.ZodiacByID(zodiac.String)
	if !ok || z.Dimension != dimension || z.XPBoost <= 0 {
		return 0, ""
	}
	bonus := int32(math.Round(float64(xpDasar) * z.XPBoost))
	if bonus < 1 {
		bonus = 1 // buff yang dijanjikan jangan sampai terlihat seperti tidak ada
	}
	return bonus, z.Buff
}
