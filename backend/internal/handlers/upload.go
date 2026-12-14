package handlers

import (
	"bytes"
	"errors"
	"io"
	"log"
	"net/http"
	"regexp"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// maksUkuranGambar adalah batas ukuran satu gambar unggahan, selaras dengan
// batas berkas bucket Supabase Storage (3 MB). Klien mengompres gambar ke
// WebP di bawah 2,5 MB sebelum mengunggah; batas ini pertahanan terakhirnya.
const maksUkuranGambar = 3_000_000 // 3 MB

// polaNamaGambar memastikan nama berkas yang diminta benar-benar keluaran
// Arutha: UUID ditambah ekstensi gambar yang diizinkan. Pola ini menutup upaya
// keluar dari folder unggahan (path traversal).
var polaNamaGambar = regexp.MustCompile(
	`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$`)

// jenisGambar memetakan tipe MIME ke ekstensi yang dipakai saat menyimpan.
var jenisGambar = map[string]string{
	"image/jpeg": ".jpg",
	"image/png":  ".png",
	"image/webp": ".webp",
}

// UnggahGambar — simpan satu gambar bukti misi.
//
// Gambar bersifat opsional: pengguna boleh menyelesaikan misi hanya dengan
// catatan. Berkas diperiksa dari isinya (bukan dari nama atau header yang
// dikirim klien, karena keduanya bisa dipalsukan), lalu disimpan dengan nama
// acak supaya tidak bisa ditebak.
func (h *Handler) UnggahGambar(c *fiber.Ctx) error {
	if _, err := currentUserID(c); err != nil {
		return err
	}

	berkas, err := c.FormFile("file")
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "tidak ada berkas gambar yang dikirim")
	}
	if berkas.Size <= 0 {
		return fiber.NewError(fiber.StatusBadRequest, "berkas gambar kosong")
	}
	if berkas.Size > maksUkuranGambar {
		return fiber.NewError(fiber.StatusBadRequest, "ukuran gambar maksimal 3 MB — gambar dari aplikasi otomatis dikompres ke WebP di bawah batas itu")
	}

	sumber, err := berkas.Open()
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "berkas gambar tidak bisa dibaca")
	}
	defer sumber.Close()

	kepala := make([]byte, 512)
	n, err := io.ReadFull(sumber, kepala)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF) {
		return fiber.NewError(fiber.StatusBadRequest, "berkas gambar tidak bisa dibaca")
	}
	tipe := http.DetectContentType(kepala[:n])
	ekstensi, ok := jenisGambar[tipe]
	if !ok {
		return fiber.NewError(fiber.StatusBadRequest, "format gambar harus JPG, PNG, atau WebP")
	}

	nama := uuid.NewString() + ekstensi

	// 512 huruf pertama yang sudah dibaca untuk mendeteksi tipe ikut dikirim
	// lagi di depan, lalu sisa berkasnya menyusul. Tujuan simpan ditentukan
	// penyimpanan.go: Supabase Storage bila kuncinya terisi, folder lokal
	// yang bisa ditulis bila belum.
	isi := io.MultiReader(bytes.NewReader(kepala[:n]), sumber)
	if err := h.simpanGambar(c.Context(), nama, tipe, isi, berkas.Size); err != nil {
		log.Printf("unggahan: gagal menyimpan %s: %v", nama, err)
		return fiber.NewError(fiber.StatusInternalServerError, "gagal menyimpan gambar")
	}

	return c.JSON(fiber.Map{
		"url":  "/uploads/" + nama,
		"nama": nama,
		"tipe": tipe,
		"byte": berkas.Size,
	})
}

// AmbilGambar — sajikan gambar bukti kepada pengguna yang sudah masuk.
//
// Gambar tidak disajikan sebagai folder publik: bukti pribadi pengguna tidak
// seharusnya bisa dibuka siapa pun yang menebak alamatnya. Nama berkas juga
// diperiksa ketat sebelum disentuh, sehingga permintaan seperti
// "../../.env" langsung ditolak.
func (h *Handler) AmbilGambar(c *fiber.Ctx) error {
	if _, err := currentUserID(c); err != nil {
		return err
	}
	nama := strings.TrimSpace(c.Params("file"))
	if !polaNamaGambar.MatchString(nama) {
		return fiber.NewError(fiber.StatusBadRequest, "nama berkas tidak valid")
	}

	gambar, err := h.ambilGambar(c.Context(), nama)
	if err != nil {
		if errors.Is(err, errGambarTidakAda) {
			// Berkasnya terbukti tidak ada. Bila ada avatar yang masih
			// menunjuk ke sini (yatim dari sebelum Supabase Storage),
			// kosongkan referensinya sekalian supaya klien berhenti
			// memintanya berulang-ulang. Hanya kolom avatar_url yang
			// alamatnya sama persis yang disentuh — referensi bukti misi
			// tidak pernah ikut terhapus. Kegagalan pembersihan tidak
			// mengubah jawaban 404-nya.
			if dibersihkan, errBersih := h.Q.KosongkanAvatarYatim(c.Context(), "/uploads/"+nama); errBersih != nil {
				log.Printf("unggahan: gagal membersihkan avatar yatim %s: %v", nama, errBersih)
			} else if dibersihkan > 0 {
				log.Printf("unggahan: %d avatar yatim %s dikosongkan", dibersihkan, nama)
			}
			return fiber.NewError(fiber.StatusNotFound, "gambar tidak ditemukan")
		}
		log.Printf("unggahan: gagal mengambil %s: %v", nama, err)
		return fiber.NewError(fiber.StatusInternalServerError, "gambar tidak bisa diambil")
	}

	c.Set(fiber.HeaderCacheControl, "private, max-age=3600")
	c.Set(fiber.HeaderContentType, gambar.Tipe)
	c.Set("X-Content-Type-Options", "nosniff")
	return c.SendStream(gambar.Isi, int(gambar.Ukuran))
}
