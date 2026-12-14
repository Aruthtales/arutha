package handlers

import (
	"fmt"
	"testing"

	dbgen "github.com/aruthtale/arutha/backend/internal/db"
)

func misiUji(status, jenis string, n int) []dbgen.AruthaQuestLog {
	out := make([]dbgen.AruthaQuestLog, 0, n)
	for i := 0; i < n; i++ {
		out = append(out, dbgen.AruthaQuestLog{
			Title:  fmt.Sprintf("%s-%s-%d", jenis, status, i),
			Type:   jenis,
			Status: status,
		})
	}
	return out
}

// Angka tab di klien hanya menghitung aktif + menunggu klaim, dan server
// tidak lagi mengirim seluruh riwayat lama: kasus screenshot pengguna
// (Daily 80 dari akumulasi expired) tidak boleh terulang dari sisi data.
func TestSaringMisiUntukKlien(t *testing.T) {
	var quests []dbgen.AruthaQuestLog
	quests = append(quests, misiUji("active", "daily", 8)...)
	quests = append(quests, misiUji("completed", "daily", 2)...)
	quests = append(quests, misiUji("expired", "daily", 80)...)
	quests = append(quests, misiUji("claimed", "weekly", 10)...)

	hasil := saringMisiUntukKlien(quests)

	hitung := map[string]int{}
	for _, q := range hasil {
		hitung[q.Status]++
	}
	if hitung["active"] != 8 {
		t.Errorf("aktif harus terkirim semua: dapat %d, mau 8", hitung["active"])
	}
	if hitung["completed"] != 2 {
		t.Errorf("menunggu klaim harus terkirim semua: dapat %d, mau 2", hitung["completed"])
	}
	if hitung["expired"] != maksMisiTerlewatTerkirim {
		t.Errorf("terlewat harus dibatasi %d: dapat %d", maksMisiTerlewatTerkirim, hitung["expired"])
	}
	// Diklaim tidak boleh ikut terpotong: angka DIKLAIM di dashboard
	// dihitung dari daftar ini.
	if hitung["claimed"] != 10 {
		t.Errorf("diklaim harus terkirim semua: dapat %d, mau 10", hitung["claimed"])
	}
	if len(hasil) != 8+2+10+maksMisiTerlewatTerkirim {
		t.Errorf("total terkirim salah: dapat %d", len(hasil))
	}
	// Urutan dipertahankan: riwayat yang disimpan adalah yang paling baru
	// (paling depan), bukan yang paling lama.
	if hasil[10].Title != "daily-expired-0" {
		t.Errorf("riwayat terbaru harus dipertahankan dulu, dapat %q", hasil[10].Title)
	}
}

func TestNormalisasiModePendamping(t *testing.T) {
	diterima := []string{"", "soul-arbiter", "soul_arbiter", "SoulArbiter", "arbiter", "soulguard", "soul-guard", "soul_guard", " arbiter "}
	for _, mode := range diterima {
		got, ok := normalisasiModePendamping(mode)
		if !ok || got != "soul-arbiter" {
			t.Errorf("mode %q harus dipetakan ke soul-arbiter, dapat %q ok=%v", mode, got, ok)
		}
	}
	for _, mode := range []string{"entah", "admin", "soul", "arbiter2"} {
		if _, ok := normalisasiModePendamping(mode); ok {
			t.Errorf("mode tidak dikenal %q harus ditolak", mode)
		}
	}
}

// Sapuan klaim otomatis hanya menyentuh misi yang sudah selesai tetapi
// hadiahnya belum terklaim. Misi aktif belum berhak atas hadiah, dan misi
// yang sudah diklaim tidak boleh diberi XP kedua kalinya.
func TestMisiMenungguHadiah(t *testing.T) {
	var quests []dbgen.AruthaQuestLog
	quests = append(quests, misiUji("active", "daily", 3)...)
	quests = append(quests, misiUji("completed", "daily", 2)...)
	quests = append(quests, misiUji("claimed", "weekly", 4)...)
	quests = append(quests, misiUji("expired", "daily", 5)...)

	menunggu := misiMenungguHadiah(quests)
	if len(menunggu) != 2 {
		t.Fatalf("menunggu hadiah = %d misi, ingin 2", len(menunggu))
	}
	for _, q := range menunggu {
		if q.Status != "completed" {
			t.Fatalf("sapuan menyentuh misi berstatus %q", q.Status)
		}
	}
	if got := misiMenungguHadiah(nil); len(got) != 0 {
		t.Fatalf("daftar kosong menghasilkan %d misi", len(got))
	}
}
