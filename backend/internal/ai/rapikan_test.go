package ai

import "testing"

func TestRapikanBalasan(t *testing.T) {
	kasus := []struct {
		nama   string
		masuk  string
		keluar string
	}{
		{
			nama:   "tanda pisah panjang jadi koma",
			masuk:  "Loop itu—konsep yang sama—di semua bahasa.",
			keluar: "Loop itu, konsep yang sama, di semua bahasa.",
		},
		{
			nama:   "rentang angka tetap pakai tanda hubung",
			masuk:  "Sisihkan 10–20 menit aja.",
			keluar: "Sisihkan 10-20 menit aja.",
		},
		{
			nama:   "judul markdown dibuang penandanya",
			masuk:  "### Langkah\n\nMulai dari yang kecil.",
			keluar: "Langkah\n\nMulai dari yang kecil.",
		},
		{
			nama:   "butir bintang jadi tanda hubung",
			masuk:  "* Potong jadi tiga\n* Mulai dari yang gampang",
			keluar: "- Potong jadi tiga\n- Mulai dari yang gampang",
		},
		{
			nama:   "tanda kutip melengkung disamakan",
			masuk:  "Katanya “mulai aja dulu”, gitu.",
			keluar: "Katanya \"mulai aja dulu\", gitu.",
		},
		{
			nama:   "spasi tak-terpisah jadi spasi biasa",
			masuk:  "10\u00a0menit\u00a0aja",
			keluar: "10 menit aja",
		},
		{
			nama:   "baris kosong beruntun dirapatkan",
			masuk:  "Satu.\n\n\n\nDua.",
			keluar: "Satu.\n\nDua.",
		},
		{
			nama:   "tanda hubung non-putus jadi biasa",
			masuk:  "To\u2011do list kecil",
			keluar: "To-do list kecil",
		},
		{
			nama:   "tanda seru beruntun jadi satu",
			masuk:  "Ayo mulai!!!",
			keluar: "Ayo mulai!",
		},
		{
			nama:   "elipsis satu karakter jadi tiga titik",
			masuk:  "Coba dulu\u2026",
			keluar: "Coba dulu...",
		},
		{
			nama:   "teks kosong dibiarkan kosong",
			masuk:  "",
			keluar: "",
		},
	}

	for _, k := range kasus {
		t.Run(k.nama, func(t *testing.T) {
			hasil := RapikanBalasan(k.masuk)
			if hasil != k.keluar {
				t.Errorf("\nmasuk : %q\nharap : %q\ndapat : %q", k.masuk, k.keluar, hasil)
			}
		})
	}
}

// TestRapikanBalasanBlokKodeUtuh memastikan kode tidak ikut diubah: mengganti
// tanda hubung atau tanda kutip di dalam kode bisa mengubah artinya.
func TestRapikanBalasanBlokKodeUtuh(t *testing.T) {
	masuk := "Coba ini:\n\n```go\nx := a—b // “kode”\n```\n\nSisanya—aman."
	harap := "Coba ini:\n\n```go\nx := a—b // “kode”\n```\n\nSisanya, aman."
	dapat := RapikanBalasan(masuk)
	if dapat != harap {
		t.Errorf("\nharap : %q\ndapat : %q", harap, dapat)
	}
}

func TestUtuhkanAkhir(t *testing.T) {
	kasus := []struct {
		nama      string
		masuk     string
		terpotong bool
		mau       string
	}{
		{"utuh dibiarkan", "Kamu capek, itu wajar. Istirahat dulu ya.", false, "Kamu capek, itu wajar. Istirahat dulu ya."},
		{"terpotong tengah kata", "Kamu capek, itu wajar banget dan nggak apa-apa. Sekarang coba rebahan dulu, lalu matiin semua pikiran soal targ", true, "Kamu capek, itu wajar banget dan nggak apa-apa."},
		{"belum ditutup titik", "Kamu capek, itu wajar banget dan nggak apa-apa. Sekarang coba rebahan dulu", false, "Kamu capek, itu wajar banget dan nggak apa-apa."},
		{"satu kalimat belum ditutup", "Istirahat dulu", true, "Istirahat dulu."},
	}
	for _, k := range kasus {
		if dapat := UtuhkanAkhir(k.masuk, k.terpotong); dapat != k.mau {
			t.Errorf("%s: dapat %q, mau %q", k.nama, dapat, k.mau)
		}
	}
}

func TestBatasiDuaParagraf(t *testing.T) {
	masuk := "Paragraf satu.\n\nParagraf dua.\n\nParagraf tiga.\n\nParagraf empat?"
	if dapat := BatasiDuaParagraf(masuk); dapat != "Paragraf satu.\n\nParagraf dua. Paragraf tiga. Paragraf empat?" {
		t.Errorf("obrolan biasa: dapat %q", dapat)
	}
	rencana := "Ini rencananya.\n\n1. Hari pertama baca.\n2. Hari kedua latihan.\n\nSemangat ya."
	if dapat := BatasiDuaParagraf(rencana); dapat != rencana {
		t.Errorf("rencana terstruktur tidak boleh diubah: dapat %q", dapat)
	}
}
