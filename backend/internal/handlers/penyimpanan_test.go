package handlers

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/aruthtale/arutha/backend/internal/config"
)

const namaGambarUji = "9f1c0a3e-1111-4222-8333-444455556666.webp"

// serverStoragePalsu meniru Supabase Storage secukupnya: simpan, ambil, hapus
// objek di satu bucket, sambil memeriksa header kunci yang dikirim backend.
func serverStoragePalsu(t *testing.T) (*httptest.Server, map[string][]byte) {
	t.Helper()
	var mu sync.Mutex
	objek := map[string][]byte{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer kunci-uji" || r.Header.Get("apikey") != "kunci-uji" {
			t.Errorf("header kunci salah: Authorization=%q apikey=%q",
				r.Header.Get("Authorization"), r.Header.Get("apikey"))
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		const awalan = "/storage/v1/object/arutha-uploads/"
		if !strings.HasPrefix(r.URL.Path, awalan) {
			t.Errorf("jalur tidak dikenal: %s", r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
			return
		}
		nama := strings.TrimPrefix(r.URL.Path, awalan)
		mu.Lock()
		defer mu.Unlock()
		switch r.Method {
		case http.MethodPost:
			if r.Header.Get("x-upsert") != "false" {
				t.Errorf("x-upsert harus false, dapat %q", r.Header.Get("x-upsert"))
			}
			if r.Header.Get("Content-Type") != "image/webp" {
				t.Errorf("Content-Type harus image/webp, dapat %q", r.Header.Get("Content-Type"))
			}
			isi, _ := io.ReadAll(r.Body)
			objek[nama] = isi
			w.WriteHeader(http.StatusOK)
		case http.MethodHead:
			if _, ada := objek[nama]; !ada {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusOK)
		case http.MethodGet:
			isi, ada := objek[nama]
			if !ada {
				// Storage sungguhan menjawab 400 untuk objek yang tidak ada.
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			_, _ = w.Write(isi)
		case http.MethodDelete:
			delete(objek, nama)
			w.WriteHeader(http.StatusOK)
		default:
			w.WriteHeader(http.StatusMethodNotAllowed)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, objek
}

func handlerSupabaseUji(srv *httptest.Server) *Handler {
	return &Handler{Cfg: config.Config{
		SupabaseURL:            srv.URL,
		SupabaseServiceRoleKey: "kunci-uji",
		SupabaseStorageBucket:  "arutha-uploads",
		UploadDir:              "/tidak-dipakai",
	}}
}

func TestPenyimpananSupabaseSimpanAmbilHapus(t *testing.T) {
	srv, objek := serverStoragePalsu(t)
	h := handlerSupabaseUji(srv)
	ctx := context.Background()
	isi := []byte("isi gambar webp palsu")

	if err := h.simpanGambar(ctx, namaGambarUji, "image/webp", bytes.NewReader(isi), int64(len(isi))); err != nil {
		t.Fatalf("simpan: %v", err)
	}
	if !bytes.Equal(objek[namaGambarUji], isi) {
		t.Fatalf("objek tersimpan salah: %q", objek[namaGambarUji])
	}

	gambar, err := h.ambilGambar(ctx, namaGambarUji)
	if err != nil {
		t.Fatalf("ambil: %v", err)
	}
	dapat, _ := io.ReadAll(gambar.Isi)
	_ = gambar.Isi.Close()
	if !bytes.Equal(dapat, isi) || gambar.Tipe != "image/webp" {
		t.Fatalf("ambil salah: isi %q tipe %q", dapat, gambar.Tipe)
	}

	// Foto bukti untuk model penglihat membaca dari Storage yang sama.
	part, err := h.bacaGambarBukti(ctx, "/uploads/"+namaGambarUji)
	if err != nil {
		t.Fatalf("baca bukti: %v", err)
	}
	if !bytes.Equal(part.Data, isi) || part.MIME != "image/webp" {
		t.Fatalf("bukti salah: %q %q", part.Data, part.MIME)
	}

	if err := h.hapusGambar(ctx, namaGambarUji); err != nil {
		t.Fatalf("hapus: %v", err)
	}
	if _, ada := objek[namaGambarUji]; ada {
		t.Fatal("objek masih ada setelah dihapus")
	}
	if _, err := h.ambilGambar(ctx, namaGambarUji); !errors.Is(err, errGambarTidakAda) {
		t.Fatalf("ambil setelah hapus harus errGambarTidakAda, dapat %v", err)
	}
	// Menghapus yang sudah tidak ada tetap berhasil.
	if err := h.hapusGambar(ctx, namaGambarUji); err != nil {
		t.Fatalf("hapus kedua harus berhasil: %v", err)
	}
}

func TestPenyimpananLokalCadangan(t *testing.T) {
	dir := t.TempDir()
	h := &Handler{Cfg: config.Config{UploadDir: filepath.Join(dir, "uploads")}}
	ctx := context.Background()
	isi := []byte("gambar lokal")

	if h.pakaiSupabase() {
		t.Fatal("tanpa kunci harus mode lokal")
	}
	if err := h.simpanGambar(ctx, namaGambarUji, "image/webp", bytes.NewReader(isi), int64(len(isi))); err != nil {
		t.Fatalf("simpan lokal: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "uploads", namaGambarUji)); err != nil {
		t.Fatalf("berkas lokal tidak ada: %v", err)
	}
	gambar, err := h.ambilGambar(ctx, namaGambarUji)
	if err != nil {
		t.Fatalf("ambil lokal: %v", err)
	}
	dapat, _ := io.ReadAll(gambar.Isi)
	_ = gambar.Isi.Close()
	if !bytes.Equal(dapat, isi) {
		t.Fatalf("isi lokal salah: %q", dapat)
	}
	if err := h.hapusGambar(ctx, namaGambarUji); err != nil {
		t.Fatalf("hapus lokal: %v", err)
	}
	if _, err := h.ambilGambar(ctx, namaGambarUji); !errors.Is(err, errGambarTidakAda) {
		t.Fatalf("ambil setelah hapus harus errGambarTidakAda, dapat %v", err)
	}
}

func TestHapusGambarMenolakNamaTidakValid(t *testing.T) {
	h := &Handler{Cfg: config.Config{UploadDir: t.TempDir()}}
	for _, nama := range []string{"../../.env", "bukan-uuid.jpg", "", "9f1c0a3e-1111-4222-8333-444455556666.svg"} {
		if err := h.hapusGambar(context.Background(), nama); err == nil {
			t.Errorf("nama %q seharusnya ditolak", nama)
		}
	}
}

func TestCekGambarAdaSupabase(t *testing.T) {
	srv, _ := serverStoragePalsu(t)
	h := handlerSupabaseUji(srv)
	ctx := context.Background()

	if err := h.cekGambarAda(ctx, namaGambarUji); !errors.Is(err, errGambarTidakAda) {
		t.Fatalf("belum ada harus errGambarTidakAda, dapat %v", err)
	}
	isi := []byte("isi gambar webp palsu")
	if err := h.simpanGambar(ctx, namaGambarUji, "image/webp", bytes.NewReader(isi), int64(len(isi))); err != nil {
		t.Fatalf("simpan: %v", err)
	}
	if err := h.cekGambarAda(ctx, namaGambarUji); err != nil {
		t.Fatalf("sudah ada harus nil, dapat %v", err)
	}
}

func TestCekGambarAdaLokal(t *testing.T) {
	h := &Handler{Cfg: config.Config{UploadDir: t.TempDir()}}
	ctx := context.Background()
	if err := h.cekGambarAda(ctx, namaGambarUji); !errors.Is(err, errGambarTidakAda) {
		t.Fatalf("belum ada harus errGambarTidakAda, dapat %v", err)
	}
	isi := []byte("gambar lokal")
	if err := h.simpanGambar(ctx, namaGambarUji, "image/webp", bytes.NewReader(isi), int64(len(isi))); err != nil {
		t.Fatalf("simpan lokal: %v", err)
	}
	if err := h.cekGambarAda(ctx, namaGambarUji); err != nil {
		t.Fatalf("sudah ada harus nil, dapat %v", err)
	}
}
