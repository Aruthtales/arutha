package handlers

import (
	"context"
	"strings"
	"testing"
)

func TestPeriksaBuktiWajarMenolak(t *testing.T) {
	judul := "Lakukan olahraga ringan selama dua puluh menit setiap hari"
	deskripsi := "Jadwalkan dan lakukan olahraga minimal tiga kali dalam seminggu."

	kasus := []struct {
		nama  string
		bukti string
	}{
		{"terlalu pendek", "ok sudah beres"},
		{"kata diulang", "test test test test test"},
		{"huruf acak", "asdkjhasd qwerty zxcvbn"},
		{"huruf acak tanpa vokal", "qwrtpsdfg hjklmnbcv"},
		{"menyalin judul", judul},
		{"menyalin judul dan deskripsi", judul + " " + deskripsi},
		{"deretan angka", "1111 2222 3333 4444 5555"},
	}

	for _, k := range kasus {
		if ok, _ := periksaBuktiWajar(k.bukti, judul, deskripsi); ok {
			t.Errorf("kasus %q seharusnya DITOLAK, tetapi lolos: %q", k.nama, k.bukti)
		}
	}
}

func TestPeriksaBuktiWajarMeloloskan(t *testing.T) {
	judul := "Jalan cepat 20 menit"
	deskripsi := "Jalan cepat keliling kompleks untuk menjaga kebugaran."

	kasus := []string{
		"tadi pagi saya jalan cepat 20 menit keliling kompleks sampai keringatan",
		"saya jogging tiga puluh menit di lapangan dekat rumah, lalu pendinginan",
		"olahraga rutin: push up 20 kali dan sit up 30 kali selesai sebelum sarapan",
		"sudah olahraga ringan, tadi sore bersepeda keliling kampung bersama adik",
	}

	for _, bukti := range kasus {
		if ok, pesan := periksaBuktiWajar(bukti, judul, deskripsi); !ok {
			t.Errorf("bukti wajar seharusnya LOLOS, tetapi ditolak (%s): %q", pesan, bukti)
		}
	}
}

func TestBacaGambarBuktiMenolakNamaLuarPola(t *testing.T) {
	kasus := []string{
		"../../.env",
		"/uploads/../../.env",
		"bukan-uuid.jpg",
		"9f1c0a3e-1111-2222-3333-444455556666.svg",
	}
	h := &Handler{}
	for _, url := range kasus {
		if _, err := h.bacaGambarBukti(context.Background(), url); err == nil {
			t.Errorf("nama %q seharusnya ditolak", url)
		}
	}
}

// Kasus temuan uji manual: misi "Dua puluh push-up" dengan catatan yang
// menyebut tindakan dan rasa sesudahnya adalah bukti jujur yang harus lolos
// — dan cukup kuat untuk tidak menunggu AI sama sekali.
func TestAnalisisBuktiScreenshotKuatTanpaAI(t *testing.T) {
	h := analisisBukti(
		"setelah saya melakukan push up badan saya terasa sakit di bagian dada dan juga tangan",
		"Dua puluh push-up",
		"Dua puluh push-up hari ini. Boleh dicicil lima-lima, yang penting selesai.",
	)
	if !h.lolos {
		t.Fatalf("bukti screenshot seharusnya lolos, ditolak: %s", h.pesan)
	}
	if !h.kuat {
		t.Fatalf("bukti screenshot seharusnya kuat (tanpa AI): %+v", h)
	}
	if !h.kaitanMisi || h.jumlahRincian < 2 {
		t.Fatalf("kaitan/rincian tidak sesuai: %+v", h)
	}
}

func TestAnalisisBuktiMenolakKlaimGenerikDanTempelan(t *testing.T) {
	judul := "Dua puluh push-up"
	deskripsi := "Dua puluh push-up hari ini. Boleh dicicil lima-lima, yang penting selesai."

	kasus := []struct {
		nama  string
		bukti string
	}{
		{"klaim generik", "saya sudah menyelesaikan misi ini dengan sangat baik dan menyenangkan sekali"},
		{"klaim generik berwaktu", "tadi pagi saya sudah menyelesaikan misi ini dengan sangat baik sekali"},
		{"pujian kosong", "misinya sangat seru dan menyenangkan sekali pokoknya mantap banget deh"},
		{"olahraga generik", "saya melakukan olahraga tadi pagi dengan baik dan sangat menyenangkan"},
		{"salinan judul berbantalan", "dua puluh push up sudah selesai tadi pagi ya"},
		{"frasa diulang", "push up push up push up push up selesai"},
		{"kata isi diulang", "olahraga olahraga olahraga olahraga tadi pagi selesai"},
		{"huruf diulang", "saya sudah push up selesaiiiiii tadi pagi"},
		{"tanpa rincian", "saya benar benar sudah mengerjakan semuanya sampai tuntas pokoknya"},
	}

	for _, k := range kasus {
		if h := analisisBukti(k.bukti, judul, deskripsi); h.lolos {
			t.Errorf("kasus %q seharusnya DITOLAK, tetapi lolos: %q", k.nama, k.bukti)
		}
	}
}

// Bukti jujur dari semua dimensi harus lolos; yang nyambung dan rinci juga
// kuat sehingga tidak menunggu AI.
func TestAnalisisBuktiJujurSemuaDimensiKuat(t *testing.T) {
	kasus := []struct {
		nama      string
		judul     string
		deskripsi string
		bukti     string
	}{
		{"raga", "Jalan cepat 20 menit", "Jalan cepat keliling kompleks untuk menjaga kebugaran.",
			"tadi pagi saya jalan cepat 20 menit keliling kompleks sampai keringatan"},
		{"jiwa", "Duduk diam sepuluh menit", "Duduk diam dan fokus pada napas.",
			"tadi malam saya duduk diam di kamar selama sepuluh menit, hati terasa lebih tenang"},
		{"harta", "Catat pengeluaran hari ini", "Catat semua pengeluaranmu hari ini.",
			"saya mencatat pengeluaran jajan sebesar dua puluh ribu di catatan ponsel tadi sore"},
		{"ilmu", "Baca buku sepuluh halaman", "Baca buku apa pun sepuluh halaman.",
			"tadi malam saya membaca buku sejarah sampai sepuluh halaman dan mulai paham isinya"},
		{"karma", "Bantu satu orang hari ini", "Bantu satu orang dengan hal kecil.",
			"tadi sore saya membantu ibu membawa belanjaan dari warung sampai depan rumah"},
	}

	for _, k := range kasus {
		h := analisisBukti(k.bukti, k.judul, k.deskripsi)
		if !h.lolos {
			t.Errorf("dimensi %s: bukti jujur ditolak (%s): %q", k.nama, h.pesan, k.bukti)
		}
		if !h.kuat {
			t.Errorf("dimensi %s: bukti jujur seharusnya kuat: %+v", k.nama, h)
		}
	}
}

// Bukti yang lolos aturan lokal tetapi belum cukup kuat diteruskan ke AI:
// sinonim yang tidak tertangkap kata misi, rincian yang tipis, dan cerita
// rinci yang mungkin tidak berhubungan dengan misi.
func TestAnalisisBuktiLolosTetapiBelumKuat(t *testing.T) {
	judul := "Dua puluh push-up"
	deskripsi := "Dua puluh push-up hari ini. Boleh dicicil lima-lima, yang penting selesai."

	kasus := []struct {
		nama  string
		bukti string
	}{
		{"sinonim", "tadi pagi saya latihan dada memakai berat badan sendiri sampai tangan gemetar"},
		{"rincian tipis", "saya sudah menyelesaikan push up tadi pagi dengan baik"},
		{"mungkin tidak berhubungan", "tadi pagi saya memasak nasi goreng di dapur sampai kenyang sekali"},
	}

	for _, k := range kasus {
		h := analisisBukti(k.bukti, judul, deskripsi)
		if !h.lolos {
			t.Errorf("kasus %q seharusnya lolos ke AI, ditolak lokal (%s)", k.nama, h.pesan)
		}
		if h.kuat {
			t.Errorf("kasus %q seharusnya belum kuat (perlu AI): %+v", k.nama, h)
		}
	}
}

// Kasus temuan Zennn: misi "Tidur sebelum jam sebelas" dengan catatan persis
// "okelah nanti saya tidur jam @0" sempat diterima +35 XP saat penilai AI
// mati. Itu janji masa depan yang sangat pendek — harus ditolak lokal dengan
// alasan yang jelas, sebelum AI dipanggil sama sekali.
func TestAnalisisBuktiJanjiMasaDepanDitolak(t *testing.T) {
	kasus := []struct {
		nama      string
		judul     string
		deskripsi string
		bukti     string
	}{
		{"kasus persis screenshot", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"okelah nanti saya tidur jam @0"},
		{"nanti malam", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"nanti malam saya tidur jam sepuluh di kamar"},
		{"akan", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"saya akan tidur jam sepuluh malam ini di kamar"},
		{"besok push up", "Dua puluh push-up", "Dua puluh push-up hari ini.",
			"besok saya push up dua puluh kali di lapangan"},
		{"mau", "Dua puluh push-up", "Dua puluh push-up hari ini.",
			"saya mau push up dua puluh kali di kamar nanti"},
		{"sebentar lagi", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"sebentar lagi saya tidur jam sepuluh malam ini"},
		{"minggu depan", "Jalan cepat 20 menit", "Jalan cepat keliling kompleks.",
			"minggu depan saya jalan cepat keliling kompleks bersama adik"},
	}

	for _, k := range kasus {
		h := analisisBukti(k.bukti, k.judul, k.deskripsi)
		if h.lolos {
			t.Errorf("kasus %q seharusnya DITOLAK sebagai janji, tetapi lolos: %q", k.nama, k.bukti)
		}
		if !strings.Contains(h.pesan, "janji") {
			t.Errorf("kasus %q: pesan harus menyebut janji, dapat %q", k.nama, h.pesan)
		}
	}
}

// Rencana lanjutan di ekor catatan dan janji yang disertai cerita pengerjaan
// bukan janji kosong: bukti jujur seperti ini tetap lolos.
func TestAnalisisBuktiRencanaLanjutanTetapLolos(t *testing.T) {
	kasus := []struct {
		nama      string
		judul     string
		deskripsi string
		bukti     string
	}{
		{"besok lanjut lagi", "Dua puluh push-up", "Dua puluh push-up hari ini.",
			"push up 20 kali dada pegal besok lanjut lagi"},
		{"sudah tidur, besok lebih awal", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"tadi malam saya tidur jam sepuluh di kamar, besok mau lebih awal lagi"},
		{"tidak akan menyerah", "Dua puluh push-up", "Dua puluh push-up hari ini.",
			"saya tidak akan menyerah, push up 20 kali dada dan tangan pegal"},
	}

	for _, k := range kasus {
		if h := analisisBukti(k.bukti, k.judul, k.deskripsi); !h.lolos {
			t.Errorf("kasus %q seharusnya LOLOS, ditolak (%s): %q", k.nama, h.pesan, k.bukti)
		}
	}
}

// Catatan sangat pendek yang isinya tipis ditolak walau menyebut kata misi
// dan penanda jam; yang pendek tetapi padat rincian tetap lolos, dan yang
// sangat padat langsung kuat tanpa menunggu AI.
func TestAnalisisBuktiSangatPendek(t *testing.T) {
	ditolak := []struct {
		nama      string
		judul     string
		deskripsi string
		bukti     string
	}{
		{"klaim tidur pendek", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"saya sudah tidur tadi malam ini"},
		{"kata misi plus jam", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.",
			"tidur jam 10 malam ini saja"},
		{"klaim push up pendek", "Dua puluh push-up", "Dua puluh push-up hari ini.",
			"push up sudah selesai tadi pagi"},
	}
	for _, k := range ditolak {
		if h := analisisBukti(k.bukti, k.judul, k.deskripsi); h.lolos {
			t.Errorf("kasus %q seharusnya DITOLAK, tetapi lolos: %q", k.nama, k.bukti)
		}
	}

	// Pendek, padat, nyambung: kuat, selesai lokal tanpa AI.
	h := analisisBukti("push up 20 kali dada pegal sekali", "Dua puluh push-up", "Dua puluh push-up hari ini.")
	if !h.lolos || !h.kuat {
		t.Errorf("bukti pendek padat seharusnya lolos dan kuat: %+v", h)
	}

	// Pendek dengan rincian cukup untuk diteruskan ke AI, tetapi belum kuat:
	// nasibnya ditentukan AI, dan saat AI mati ia ditolak sementara.
	h = analisisBukti("tidur jam 10 semalam di kamar", "Tidur sebelum jam sebelas", "Tidur sebelum jam sebelas malam ini.")
	if !h.lolos {
		t.Errorf("bukti pendek berincian seharusnya lolos ke AI, ditolak: %s", h.pesan)
	}
	if h.kuat {
		t.Errorf("bukti pendek tipis tidak boleh kuat: %+v", h)
	}
}

// BenchmarkAnalisisBukti mengukur jalur lokal yang kini menangani bukti teks
// kuat: harus jauh di bawah satu milidetik, bukan puluhan detik menunggu AI.
func BenchmarkAnalisisBukti(b *testing.B) {
	for i := 0; i < b.N; i++ {
		analisisBukti(buktiScreenshot, "Dua puluh push-up",
			"Dua puluh push-up hari ini. Boleh dicicil lima-lima, yang penting selesai.")
	}
}

// Kasus persis screenshot 15 Des 2026: bukti hasil misi napas tanpa menyebut
// kata "napas" harus kuat secara lokal, tidak bergantung penilai AI.
func TestBuktiNapasHasilSegarKuatLokal(t *testing.T) {
	h := analisisBukti(
		"sudah saya sekarang menjadi lebih segar lagi, dan juga sekarang saya menjadi lebih sehat",
		"Napas 4-7-8 lima menit",
		"Tarik napas empat detik, tahan tujuh detik, buang delapan detik. Ulangi sepuluh kali.",
	)
	if !h.lolos || !h.kuat {
		t.Fatalf("bukti napas jujur harus lolos kuat lokal: %+v", h)
	}
	// Janji masa depan tetap ditolak.
	j := analisisBukti("nanti saya napas lima menit biar segar dan sehat", "Napas 4-7-8 lima menit", "Tarik napas empat detik.")
	if j.lolos {
		t.Fatalf("janji masa depan tidak boleh lolos: %+v", j)
	}
}
