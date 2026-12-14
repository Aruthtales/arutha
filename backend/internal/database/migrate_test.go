package database

import "testing"

// Migrasi tersemat harus lengkap, berurutan, dan tanpa versi ganda —
// kekurangan satu berkas berarti skema produksi tertinggal diam-diam.
func TestDaftarMigrasiLengkapBerurutan(t *testing.T) {
	semua, err := daftarMigrasi()
	if err != nil {
		t.Fatalf("daftarMigrasi: %v", err)
	}
	if len(semua) < 21 {
		t.Fatalf("migrasi tersemat hanya %d, diharapkan minimal 21", len(semua))
	}
	for i, m := range semua {
		if m.versi != i+1 {
			t.Fatalf("migrasi ke-%d versi %d (%s), urutan bolong", i, m.versi, m.nama)
		}
		if len(m.sql) == 0 {
			t.Fatalf("migrasi %s kosong", m.nama)
		}
	}
	// Setiap versi lama wajib punya penanda baseline supaya basis data
	// produksi tanpa tabel pelacak tidak menjalankan ulang migrasi lama.
	for _, m := range semua {
		if _, ok := penandaVersi[m.versi]; !ok {
			t.Fatalf("versi %d (%s) belum punya penanda baseline", m.versi, m.nama)
		}
	}
}
