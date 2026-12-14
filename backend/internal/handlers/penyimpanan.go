package handlers

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Penyimpanan gambar unggahan (foto profil dan bukti misi).
//
// Penyimpanan utama adalah bucket privat Supabase Storage: backend yang
// mengunggah dan menyajikan gambarnya memakai kunci service role yang hanya
// hidup di server, jadi bucket tidak pernah terbuka untuk publik dan alamat
// yang disimpan di basis data tetap /uploads/<uuid>.<ekstensi>.
//
// Bila kunci Supabase belum diisi, gambar jatuh ke folder lokal UPLOAD_DIR
// supaya unggahan tidak mati total selama penyiapan. Mode lokal itu EPHEMERAL
// di container (hilang saat redeploy/restart) — peringatannya dicatat saat
// server mulai, lihat New.

// errGambarTidakAda menandai gambar yang diminta memang tidak ada, supaya
// pemanggil bisa membedakannya dari kegagalan penyimpanan.
var errGambarTidakAda = errors.New("gambar tidak ditemukan")

// gambarTersimpan adalah gambar yang siap dialirkan ke klien.
type gambarTersimpan struct {
	Isi    io.ReadCloser
	Tipe   string
	Ukuran int64 // -1 bila tidak diketahui
}

// pakaiSupabase menandai mode Supabase Storage aktif: kunci terisi dan alamat
// proyeknya diketahui (diisi sendiri atau diturunkan dari DATABASE_URL).
func (h *Handler) pakaiSupabase() bool {
	return h.Cfg.SupabaseServiceRoleKey != "" && h.Cfg.SupabaseURL != ""
}

func (h *Handler) klienGambar() *http.Client {
	if h.httpGambar != nil {
		return h.httpGambar
	}
	return &http.Client{Timeout: 30 * time.Second}
}

// urlObjekSupabase menyusun alamat satu objek di bucket. Nama berkas sudah
// lolos pola UUID ketat sebelum sampai sini; PathEscape tetap dipasang supaya
// tidak ada karakter yang bisa mengubah jalur permintaan.
func (h *Handler) urlObjekSupabase(nama string) string {
	bucket := h.Cfg.SupabaseStorageBucket
	if bucket == "" {
		bucket = "arutha-uploads"
	}
	return strings.TrimRight(h.Cfg.SupabaseURL, "/") +
		"/storage/v1/object/" + url.PathEscape(bucket) + "/" + url.PathEscape(nama)
}

// permintaanSupabase membuat permintaan ke Storage API dengan kunci service
// role. Kuncinya hanya ada di header permintaan keluar ini — tidak pernah
// dicatat ke log dan tidak pernah diteruskan ke klien.
func (h *Handler) permintaanSupabase(ctx context.Context, metode, nama string, isi io.Reader) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, metode, h.urlObjekSupabase(nama), isi)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+h.Cfg.SupabaseServiceRoleKey)
	req.Header.Set("apikey", h.Cfg.SupabaseServiceRoleKey)
	return req, nil
}

// simpanGambar menyimpan satu gambar yang sudah diperiksa isinya.
func (h *Handler) simpanGambar(ctx context.Context, nama, tipe string, isi io.Reader, ukuran int64) error {
	if !h.pakaiSupabase() {
		return h.simpanGambarLokal(nama, isi)
	}
	req, err := h.permintaanSupabase(ctx, http.MethodPost, nama, isi)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", tipe)
	req.Header.Set("x-upsert", "false")
	if ukuran > 0 {
		req.ContentLength = ukuran
	}
	resp, err := h.klienGambar().Do(req)
	if err != nil {
		log.Printf("unggahan: Supabase Storage tidak terjangkau saat menyimpan %s: %v", nama, err)
		return fmt.Errorf("penyimpanan gambar tidak terjangkau")
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		// Hanya statusnya yang dicatat — badan jawaban upstream dan kunci
		// tidak pernah masuk log atau jawaban ke klien.
		log.Printf("unggahan: Supabase Storage menolak simpan %s (status %d)", nama, resp.StatusCode)
		return fmt.Errorf("penyimpanan gambar menolak unggahan")
	}
	return nil
}

func (h *Handler) simpanGambarLokal(nama string, isi io.Reader) error {
	if err := os.MkdirAll(h.Cfg.UploadDir, 0o755); err != nil {
		return err
	}
	jalur := filepath.Join(h.Cfg.UploadDir, nama)
	tujuan, err := os.Create(jalur)
	if err != nil {
		return err
	}
	if _, err := io.Copy(tujuan, isi); err != nil {
		_ = tujuan.Close()
		_ = os.Remove(jalur)
		return err
	}
	return tujuan.Close()
}

// ambilGambar membuka satu gambar untuk dialirkan ke klien yang sudah masuk.
func (h *Handler) ambilGambar(ctx context.Context, nama string) (*gambarTersimpan, error) {
	tipe := tipeDariNama(nama)
	if !h.pakaiSupabase() {
		berkas, err := os.Open(filepath.Join(h.Cfg.UploadDir, nama))
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				return nil, errGambarTidakAda
			}
			return nil, err
		}
		ukuran := int64(-1)
		if info, err := berkas.Stat(); err == nil {
			ukuran = info.Size()
		}
		return &gambarTersimpan{Isi: berkas, Tipe: tipe, Ukuran: ukuran}, nil
	}

	req, err := h.permintaanSupabase(ctx, http.MethodGet, nama, nil)
	if err != nil {
		return nil, err
	}
	resp, err := h.klienGambar().Do(req)
	if err != nil {
		log.Printf("unggahan: Supabase Storage tidak terjangkau saat mengambil %s: %v", nama, err)
		return nil, fmt.Errorf("penyimpanan gambar tidak terjangkau")
	}
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusBadRequest {
		// Storage menjawab 400 untuk objek yang tidak ada. Statusnya tetap
		// dicatat supaya bucket yang belum dibuat bisa dibedakan dari log.
		log.Printf("unggahan: gambar %s tidak ada di Supabase Storage (status %d)", nama, resp.StatusCode)
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		_ = resp.Body.Close()
		return nil, errGambarTidakAda
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
		_ = resp.Body.Close()
		log.Printf("unggahan: Supabase Storage menolak ambil %s (status %d)", nama, resp.StatusCode)
		return nil, fmt.Errorf("penyimpanan gambar menolak permintaan")
	}
	return &gambarTersimpan{Isi: resp.Body, Tipe: tipe, Ukuran: resp.ContentLength}, nil
}

// cekGambarAda memastikan satu gambar benar-benar ada di penyimpanan, tanpa
// mengunduh isinya. Mengembalikan errGambarTidakAda bila terbukti tidak ada;
// kegagalan lain (jaringan, status tak dikenal) diteruskan apa adanya supaya
// pemanggil tidak menghapus referensi hanya karena penyimpanan sedang sakit.
func (h *Handler) cekGambarAda(ctx context.Context, nama string) error {
	if !h.pakaiSupabase() {
		if _, err := os.Stat(filepath.Join(h.Cfg.UploadDir, nama)); err != nil {
			if errors.Is(err, os.ErrNotExist) {
				return errGambarTidakAda
			}
			return err
		}
		return nil
	}

	req, err := h.permintaanSupabase(ctx, http.MethodHead, nama, nil)
	if err != nil {
		return err
	}
	resp, err := h.klienGambar().Do(req)
	if err != nil {
		log.Printf("unggahan: Supabase Storage tidak terjangkau saat memeriksa %s: %v", nama, err)
		return fmt.Errorf("penyimpanan gambar tidak terjangkau")
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusBadRequest {
		return errGambarTidakAda
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		log.Printf("unggahan: Supabase Storage menolak periksa %s (status %d)", nama, resp.StatusCode)
		return fmt.Errorf("penyimpanan gambar menolak permintaan")
	}
	return nil
}

// BersihkanAvatarYatim menyapu seluruh avatar unggahan dan mengosongkan
// referensi yang berkasnya terbukti sudah tidak ada di penyimpanan.
//
// Ini melengkapi pembersihan reaktif di AmbilGambar: yang itu baru berjalan
// setelah klien meminta berkas yatimnya (dan 404-nya tetap tercatat di
// konsol sekali per sesi), sedangkan sapuan ini berjalan saat server mulai
// sehingga datanya bersih sebelum ada klien yang meminta. Hanya kolom
// avatar_url yang disentuh dan hanya alamat yang sama persis — referensi
// bukti misi tidak pernah ikut terhapus. Kegagalan memeriksa satu berkas
// tidak menghentikan sapuan dan tidak menghapus referensinya.
func (h *Handler) BersihkanAvatarYatim(ctx context.Context) {
	daftar, err := h.Q.DaftarAvatarUnggahan(ctx)
	if err != nil {
		log.Printf("unggahan: sapuan avatar yatim gagal membaca daftar: %v", err)
		return
	}
	dibersihkan := 0
	for _, alamat := range daftar {
		nama, ok := strings.CutPrefix(alamat, "/uploads/")
		if !ok || !polaNamaGambar.MatchString(nama) {
			continue
		}
		if err := h.cekGambarAda(ctx, nama); err != nil {
			if !errors.Is(err, errGambarTidakAda) {
				log.Printf("unggahan: sapuan avatar %s dilewati: %v", nama, err)
				continue
			}
			n, errBersih := h.Q.KosongkanAvatarYatim(ctx, alamat)
			if errBersih != nil {
				log.Printf("unggahan: sapuan gagal mengosongkan avatar yatim %s: %v", nama, errBersih)
				continue
			}
			dibersihkan += int(n)
		}
	}
	if dibersihkan > 0 {
		log.Printf("unggahan: sapuan awal mengosongkan %d avatar yatim", dibersihkan)
	}
}

// hapusGambar menghapus satu gambar. Gambar yang memang sudah tidak ada
// dianggap berhasil, supaya penggantian foto profil tidak gagal hanya karena
// berkas lamanya sudah hilang lebih dulu.
func (h *Handler) hapusGambar(ctx context.Context, nama string) error {
	if !polaNamaGambar.MatchString(nama) {
		return fmt.Errorf("nama gambar tidak sesuai pola")
	}
	if !h.pakaiSupabase() {
		err := os.Remove(filepath.Join(h.Cfg.UploadDir, nama))
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		return nil
	}
	req, err := h.permintaanSupabase(ctx, http.MethodDelete, nama, nil)
	if err != nil {
		return err
	}
	resp, err := h.klienGambar().Do(req)
	if err != nil {
		log.Printf("unggahan: Supabase Storage tidak terjangkau saat menghapus %s: %v", nama, err)
		return fmt.Errorf("penyimpanan gambar tidak terjangkau")
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode == http.StatusNotFound {
		return nil
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		log.Printf("unggahan: Supabase Storage menolak hapus %s (status %d)", nama, resp.StatusCode)
		return fmt.Errorf("penyimpanan gambar menolak penghapusan")
	}
	return nil
}

// tipeDariNama memetakan ekstensi nama berkas ke tipe MIME-nya. Nama sudah
// lolos pola ketat, jadi hanya tiga ekstensi ini yang mungkin.
func tipeDariNama(nama string) string {
	switch strings.ToLower(filepath.Ext(nama)) {
	case ".jpg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	}
	return "application/octet-stream"
}
