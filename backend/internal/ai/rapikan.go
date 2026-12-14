package ai

import (
	"regexp"
	"strings"
)

// RapikanBalasan menyamakan gaya tipografi balasan AI dengan gaya antarmuka
// Arutha.
//
// Arahan di system prompt sudah melarang tanda pisah panjang, emoji, tabel, dan
// judul markdown — tetapi model bahasa tetap sering menyelipkannya, terutama
// tanda pisah panjang yang dianggapnya tanda baca yang rapi. Karena itu aturan
// yang bisa ditegakkan secara mekanis ditegakkan di sini, bukan sekadar
// diminta. Arahan boleh gagal; kode tidak.
//
// Fungsi ini HANYA dipakai untuk balasan berbentuk teks bebas. Balasan yang
// berisi JSON tidak boleh melewatinya: mengganti tanda kutip melengkung menjadi
// tanda kutip biasa di dalam JSON justru merusak datanya.
func RapikanBalasan(teks string) string {
	if teks == "" {
		return teks
	}
	// Blok kode dibiarkan utuh: mengganti tanda hubung atau tanda kutip di
	// dalam kode bisa mengubah artinya.
	bagian := strings.Split(teks, "```")
	for i := 0; i < len(bagian); i += 2 {
		bagian[i] = rapikanTeksBebas(bagian[i])
	}
	// Pemangkasan spasi dilakukan pada hasil utuh, bukan per bagian: memangkas
	// tiap bagian lebih dulu akan menempelkan pagar kode ke kalimat sebelumnya.
	return strings.TrimSpace(strings.Join(bagian, "```"))
}

var (
	// Rentang angka memakai tanda hubung, bukan koma: "10-20", bukan "10, 20".
	reRentangAngka = regexp.MustCompile(`([0-9])[–—]([0-9])`)
	// Judul markdown tidak dirender antarmuka, jadi penandanya dibuang
	// supaya tidak ikut tercetak sebagai "#" di layar.
	reJudulMarkdown = regexp.MustCompile(`(?m)^[ \t]*#{1,6}[ \t]+`)
	// Butir daftar berawalan bintang ditulis ulang sebagai tanda hubung, yang
	// terbaca wajar sebagai teks biasa.
	reButirBintang   = regexp.MustCompile(`(?m)^([ \t]*)\*[ \t]+`)
	reSeruBeruntun   = regexp.MustCompile(`!{2,}`)
	reSpasiAkhir     = regexp.MustCompile(`[ \t]+\n`)
	reBarisKosong    = regexp.MustCompile(`\n{3,}`)
	reSpasiKhusus    = regexp.MustCompile(`[\x{00a0}\x{2007}\x{202f}\x{200b}\x{feff}]`)
	reTandaTitikTiga = regexp.MustCompile(`\.{4,}`)
)

// penggantiPisah memetakan tanda pisah dan tanda kutip gaya tipografi ke bentuk
// yang dipakai antarmuka. Tanda pisah panjang (—) tidak dipakai di Arutha.
var penggantiPisah = strings.NewReplacer(
	"\u2011", "-", // non-breaking hyphen
	"\u2212", "-", // tanda kurang
	"\u2012", "-", // figure dash
	"\u2015", ", ", // horizontal bar
	"\u2014", ", ", // em dash
	"\u2013", ", ", // en dash (rentang angka sudah ditangani lebih dulu)
	"\u201c", "\"", // kutip pembuka melengkung
	"\u201d", "\"", // kutip penutup melengkung
	"\u2018", "'",
	"\u2019", "'",
	"\u2026", "...", // elipsis satu karakter
)

func rapikanTeksBebas(s string) string {
	s = reRentangAngka.ReplaceAllString(s, "$1-$2")
	s = penggantiPisah.Replace(s)

	// Spasi tak-terpisah dan spasi lebar nol membuat pemenggalan baris di
	// layar ponsel jadi aneh, jadi disamakan dengan spasi biasa.
	s = reSpasiKhusus.ReplaceAllString(s, " ")

	s = reGarisPemisah.ReplaceAllString(s, "")
	s = reJudulMarkdown.ReplaceAllString(s, "")
	s = reButirBintang.ReplaceAllString(s, "$1- ")
	s = reSeruBeruntun.ReplaceAllString(s, "!")
	s = reTandaTitikTiga.ReplaceAllString(s, "...")

	s = reSpasiAkhir.ReplaceAllString(s, "\n")
	s = reBarisKosong.ReplaceAllString(s, "\n\n")
	return s
}

// reGarisPemisah membuang garis pemisah markdown (---, ***, ___) yang tidak
// dirender antarmuka dan hanya tampil mentah di gelembung obrolan.
var reGarisPemisah = regexp.MustCompile(`(?m)^[ \t]*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$\n?`)

// reButirDaftar menandai baris daftar; balasan berdaftar adalah pengecualian
// terstruktur dari batas dua paragraf.
var reButirDaftar = regexp.MustCompile(`(?m)^[ \t]*(?:[-*+]|\d+[.)])[ \t]+`)

// BatasiDuaParagraf menggabungkan paragraf ketiga dan seterusnya ke paragraf
// kedua untuk obrolan biasa. Balasan yang memang terstruktur (ada daftar atau
// blok kode, mis. rencana yang diminta pengguna) dibiarkan apa adanya: di
// sana memaksa dua paragraf justru membuat isinya ambigu.
func BatasiDuaParagraf(teks string) string {
	if strings.Contains(teks, "```") || reButirDaftar.MatchString(teks) {
		return teks
	}
	paragraf := strings.Split(teks, "\n\n")
	if len(paragraf) <= 2 {
		return teks
	}
	// Baris tunggal di dalam paragraf digabung dengan spasi supaya hasil
	// gabungannya tetap terbaca sebagai satu paragraf utuh.
	rapat := make([]string, 0, len(paragraf))
	for _, p := range paragraf {
		if p = strings.Join(strings.Fields(p), " "); p != "" {
			rapat = append(rapat, p)
		}
	}
	if len(rapat) <= 2 {
		return strings.Join(rapat, "\n\n")
	}
	return rapat[0] + "\n\n" + strings.Join(rapat[1:], " ")
}

// UtuhkanAkhir memastikan balasan tidak pernah berakhir menggantung di tengah
// kata atau kalimat. Bila model berhenti karena batas token (terpotong) atau
// kalimat terakhirnya memang belum ditutup tanda akhir, teks dipangkas ke
// kalimat lengkap terakhir. Balasan yang sudah berakhir utuh tidak diubah.
func UtuhkanAkhir(teks string, terpotong bool) string {
	t := strings.TrimSpace(teks)
	if t == "" || strings.HasSuffix(t, "```") {
		return t
	}
	terakhir := []rune(t)
	switch terakhir[len(terakhir)-1] {
	case '.', '!', '?', '"', '\'', ')', ':', ';':
		if !terpotong {
			return t
		}
	}
	// Cari tanda akhir kalimat terakhir yang diikuti spasi/baris baru atau
	// berada cukup jauh dari awal, lalu pangkas sesudahnya.
	batas := -1
	for i, r := range t {
		if (r == '.' || r == '!' || r == '?') && i > 40 {
			batas = i + len(string(r))
		}
	}
	if batas > 0 && batas < len(t) {
		return strings.TrimSpace(t[:batas])
	}
	if batas == len(t) {
		return t
	}
	// Tidak ada satu pun kalimat lengkap: lebih baik ditutup titik daripada
	// menggantung, isinya tetap yang ditulis model.
	return t + "."
}
