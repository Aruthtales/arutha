package handlers

import (
	"context"
	"fmt"
	"io"
	"strings"
	"unicode"

	"github.com/aruthtale/arutha/backend/internal/ai"
)

// minKataBukti adalah jumlah kata paling sedikit pada catatan bukti. Enam kata
// hanya cukup bila padat rincian konkret ("push up 20 kali, dada pegal");
// catatan di bawah delapan kata yang rincian/ isinya tipis tetap ditolak
// (lihat aturan catatan sangat pendek di analisisBukti), dan "ok", "sudah",
// atau "beres" tidak pernah bisa. Panjang saja bukan penjaga utama — rincian
// konkret di bawah yang menentukan.
const minKataBukti = 6

// hasilAnalisisBukti adalah penilaian catatan bukti TANPA AI.
//
//   - lolos: catatan melewati seluruh aturan pasti (tidak asal-asalan, tidak
//     menyalin misi, memuat rincian konkret). Yang tidak lolos ditolak
//     seketika dengan pesan yang menyebut apa yang kurang.
//   - kuat: catatan lolos DAN jelas nyambung dengan misi (menyebut kata isi
//     misi) DAN rinci — minimal dua jenis rincian konkret pada catatan
//     sepuluh kata ke atas, atau tiga jenis rincian plus empat kata isi pada
//     catatan pendek yang padat. Bukti teks sekuat ini tidak perlu menunggu
//     AI: model bahasa pun hanya membaca teks yang sama, jadi penilaiannya
//     tidak menambah bukti apa pun — hanya menambah waktu tunggu. Bukti
//     berfoto tidak pernah masuk jalur ini, karena foto harus benar-benar
//     dilihat model penglihat. Bukti yang lolos tetapi TIDAK kuat adalah
//     bukti lemah: ia wajib dinilai AI, dan bila AI tidak terjangkau ia
//     ditolak sementara — tidak pernah diterima dulu (lihat periksaBukti).
//   - kaitanMisi dan jumlahRincian mencatat dasar penilaian lokal itu untuk
//     pengujian dan pencatatan; keduanya tidak lagi dipakai meloloskan bukti
//     saat AI mati.
type hasilAnalisisBukti struct {
	lolos         bool
	pesan         string
	kuat          bool
	kaitanMisi    bool
	jumlahRincian int
}

// analisisBukti memeriksa catatan bukti TANPA AI — penjaga yang tidak bisa
// dibohongi oleh model bahasa mana pun, karena aturannya pasti dan hasilnya
// sama setiap kali.
//
// Pemeriksaan ini berjalan SEBELUM Soul Arbiter dan menutup celah yang paling
// sering dipakai untuk "menyelesaikan misi tanpa mengerjakan":
//
//  1. catatan terlalu pendek untuk memuat satu tindakan nyata;
//  2. tulisan asal-asalan (huruf acak, kata/frasa diulang-ulang);
//  3. catatan tempelan yang isinya hanya salinan judul/deskripsi misi;
//  4. klaim generik tanpa rincian konkret ("sudah selesai dengan baik") —
//     catatan harus menyebut minimal satu rincian nyata: jumlah/durasi,
//     waktu, tempat/orang/benda, atau hasil/rasa yang dialami;
//  5. janji masa depan ("nanti saya tidur jam sepuluh") — rencana mengerjakan
//     bukan bukti sudah mengerjakan;
//  6. catatan sangat pendek yang isinya tipis, walau menyebut kata misi dan
//     satu-dua penanda waktu/angka.
func analisisBukti(proof, title, description string) hasilAnalisisBukti {
	kata := pisahKata(proof)
	if len(kata) < minKataBukti {
		return hasilAnalisisBukti{pesan: "Catatan buktimu terlalu pendek. Ceritakan apa yang benar-benar kamu lakukan — minimal satu kalimat utuh."}
	}

	unik := map[string]struct{}{}
	hitung := map[string]int{}
	for _, k := range kata {
		unik[k] = struct{}{}
		hitung[k]++
	}
	// Kata yang sama mendominasi catatan: pengulangan, bukan cerita.
	if len(unik)*5 < len(kata)*2 {
		return hasilAnalisisBukti{pesan: "Catatan buktimu mengulang kata yang sama. Ceritakan tindakanmu dengan kalimatmu sendiri."}
	}
	for k, n := range hitung {
		if n >= 4 && !kataPengisi[k] {
			return hasilAnalisisBukti{pesan: "Catatan buktimu mengulang kata yang sama. Ceritakan tindakanmu dengan kalimatmu sendiri."}
		}
	}
	if adaFrasaBerulang(kata) {
		return hasilAnalisisBukti{pesan: "Catatan buktimu mengulang frasa yang sama. Ceritakan tindakanmu dengan kalimatmu sendiri."}
	}

	if adaTulisanAcak(proof) {
		return hasilAnalisisBukti{pesan: "Catatan buktimu terlihat asal-asalan. Tulis dengan kalimat biasa apa yang kamu lakukan."}
	}

	if hanyaSalinanMisi(kata, title, description) {
		return hasilAnalisisBukti{pesan: "Catatanmu hanya menyalin misinya. Ceritakan apa yang benar-benar kamu lakukan."}
	}

	// Janji masa depan bukan bukti: "nanti saya tidur jam ..." menceritakan
	// rencana, bukan pengerjaan. Ditolak dengan alasan yang jelas supaya
	// pengguna kembali sesudah benar-benar mengerjakannya, bukan mengira
	// misinya sudah tercatat selesai.
	if janjiMasaDepan(kata) {
		return hasilAnalisisBukti{pesan: "Itu masih janji untuk nanti, belum bukti pengerjaan. Kerjakan dulu misinya, lalu ceritakan apa yang benar-benar sudah kamu lakukan."}
	}

	rincian := jenisRincian(kata)
	kaitan := adaKaitanMisi(kata, title, description)
	isi := kataIsi(kata)

	// Salinan judul yang diberi bantalan kata pengisi ("<judul> sudah selesai
	// tadi pagi") tetap salinan: judulnya muncul utuh dan isi di luar judul
	// itu sendiri hampir tidak ada.
	if menyalinJudulUtuh(kata, title) && isi <= 2 && rincian < 3 {
		return hasilAnalisisBukti{pesan: "Catatanmu hanya menyalin misinya. Ceritakan apa yang benar-benar kamu lakukan, termasuk hasil atau rasanya."}
	}

	// Catatan sangat pendek hanya boleh lanjut bila padat: nyambung dengan
	// misi dan rincian serta kata isinya cukup. Enam-tujuh kata yang isinya
	// cuma kata misi ditambah penanda jam/angka ("tidur jam 10 malam ini")
	// belum menceritakan pengerjaan apa pun, jadi diminta menambah rincian
	// sekarang — bukan diteruskan ke AI dan apalagi diloloskan saat AI mati.
	if len(kata) < 8 && !(kaitan && ((rincian >= 2 && isi >= 3) || (rincian >= 3 && isi >= 2))) {
		return hasilAnalisisBukti{pesan: "Catatanmu terlalu pendek dan belum ada rincian konkretnya. Tambahkan apa yang kamu lakukan, berapa banyak atau berapa lama, di mana, atau apa hasil dan rasanya."}
	}

	// Klaim generik: sesudah kata pengisi dan kata pujian dibuang, hampir
	// tidak ada isi yang tersisa, atau tidak ada satu pun rincian konkret.
	// Kalimat seperti "saya sudah menyelesaikan misi ini dengan sangat baik"
	// bisa ditempel ke misi apa pun, jadi tidak dihitung bukti.
	if isi < 2 || rincian == 0 {
		return hasilAnalisisBukti{pesan: "Catatanmu masih terlalu umum. Sebutkan rincian nyatanya: apa yang kamu lakukan, berapa lama atau berapa banyak, di mana, atau apa hasil dan rasanya."}
	}

	// Kuat ada dua bentuk: catatan panjang yang nyambung dan rinci, atau
	// catatan pendek yang sangat padat ("push up 20 kali dada pegal sekali":
	// tiga jenis rincian dan empat kata isi dalam tujuh kata). Yang pendek
	// tetapi tipis tidak masuk keduanya — itu bukti lemah yang wajib dinilai
	// AI, bukan diloloskan lokal.
	kuat := kaitan && len(unik)*5 >= len(kata)*3 &&
		((rincian >= 2 && len(kata) >= 10 && isi >= 3) ||
			(rincian >= 3 && isi >= 4))
	return hasilAnalisisBukti{
		lolos:         true,
		kuat:          kuat,
		kaitanMisi:    kaitan,
		jumlahRincian: rincian,
	}
}

// periksaBuktiWajar adalah bentuk ringkas analisisBukti untuk penjaga awal:
// (true, "") bila catatan lolos, atau (false, alasan) bila tidak.
func periksaBuktiWajar(proof, title, description string) (bool, string) {
	h := analisisBukti(proof, title, description)
	return h.lolos, h.pesan
}

// Penanda masa depan dan penanda sudah-dikerjakan untuk janjiMasaDepan.
var (
	kataMasaDepan = buatSet(`nanti besok akan bakal hendak berencana rencananya rencana
	janji mau ingin pengen pengin`)
	kataSudahDikerjakan = buatSet(`sudah telah tadi kemarin semalam barusan selesai
	berhasil setelah usai kelar rampung`)
)

// janjiMasaDepan menandai catatan yang isinya rencana mengerjakan, bukan
// cerita pengerjaan: ada penanda masa depan ("nanti", "besok", "akan",
// "mau", ...) yang membingkai catatan dari awal, dan tidak ada satu pun
// penanda sudah dikerjakan ("sudah", "tadi", "setelah", ...).
//
// Dua pengaman supaya bukti jujur tidak ikut tertolak:
//   - penanda masa depan yang baru muncul di paruh belakang catatan adalah
//     rencana lanjutan sesudah pengerjaan ("push up 20 kali, dada pegal,
//     besok lanjut lagi"), bukan isi utama catatan;
//   - penanda yang dinegasikan ("tidak akan menyerah", "mau tidak mau saya
//     push up ...") bukan janji.
//
// Frasa "minggu/bulan/tahun depan" dikenali sebagai pasangan kata, karena
// "depan" sendiri juga berarti tempat ("di depan rumah").
func janjiMasaDepan(kata []string) bool {
	for _, k := range kata {
		if kataSudahDikerjakan[k] {
			return false
		}
	}
	for i := 0; i+1 < len(kata); i++ {
		if kata[i] == "baru" && kata[i+1] == "saja" {
			return false
		}
	}
	for i, k := range kata {
		masaDepan := kataMasaDepan[k]
		if !masaDepan && (k == "minggu" || k == "bulan" || k == "tahun") &&
			i+1 < len(kata) && kata[i+1] == "depan" {
			masaDepan = true
		}
		// "sebentar lagi" adalah janji; "sebentar" sendiri juga berarti
		// durasi singkat pada cerita pengerjaan, jadi tidak ditandai.
		if !masaDepan && k == "sebentar" && i+1 < len(kata) && kata[i+1] == "lagi" {
			masaDepan = true
		}
		if !masaDepan {
			continue
		}
		if i > 0 {
			switch kata[i-1] {
			case "tidak", "nggak", "gak", "bukan", "jangan":
				continue
			}
		}
		if k == "mau" && i+1 < len(kata) && kata[i+1] == "tidak" {
			continue
		}
		// Penanda di paruh belakang: rencana lanjutan, bukan janji utama.
		if i*2 >= len(kata) {
			return false
		}
		return true
	}
	return false
}

// pisahKata memecah teks menjadi kata (huruf/angka) berhuruf kecil.
func pisahKata(teks string) []string {
	return strings.FieldsFunc(strings.ToLower(teks), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
}

// adaTulisanAcak menandai catatan yang bukan kalimat sungguhan:
// kata tanpa huruf hidup, deretan huruf mati yang terlalu panjang, huruf yang
// sama diulang-ulang, atau keseluruhan teks yang huruf hidupnya sedikit sekali.
func adaTulisanAcak(teks string) bool {
	for _, k := range pisahKata(teks) {
		if len(k) >= 4 && !strings.ContainsAny(k, "aeiou0123456789") {
			return true
		}
	}

	lower := strings.ToLower(teks)
	run, runSama, vokal, huruf := 0, 0, 0, 0
	var sebelum rune
	for _, r := range lower {
		if r == sebelum && unicode.IsLetter(r) {
			runSama++
			if runSama >= 5 {
				return true
			}
		} else {
			runSama = 1
			sebelum = r
		}
		if !unicode.IsLetter(r) {
			run = 0
			continue
		}
		huruf++
		if strings.ContainsRune("aeiou", r) {
			vokal++
			run = 0
			continue
		}
		run++
		if run >= 6 {
			return true
		}
	}
	// Bahasa Indonesia penuh huruf hidup (±40%). Teks yang huruf hidupnya
	// di bawah 25% hampir pasti bukan kalimat.
	return huruf >= 8 && vokal*4 < huruf
}

// adaFrasaBerulang menandai pengulangan yang menggelembungkan catatan tanpa
// menambah isi: kata yang sama tiga kali beruntun, frasa dua kata yang muncul
// tiga kali, atau frasa tiga kata yang muncul dua kali.
func adaFrasaBerulang(kata []string) bool {
	beruntun := 1
	for i := 1; i < len(kata); i++ {
		if kata[i] == kata[i-1] {
			beruntun++
			if beruntun >= 3 {
				return true
			}
		} else {
			beruntun = 1
		}
	}
	for ukuran, batas := range map[int]int{2: 3, 3: 2} {
		hitung := map[string]int{}
		for i := 0; i+ukuran <= len(kata); i++ {
			frasa := strings.Join(kata[i:i+ukuran], " ")
			hitung[frasa]++
			if hitung[frasa] >= batas {
				return true
			}
		}
	}
	return false
}

// hanyaSalinanMisi menandai catatan yang tidak lebih dari salinan judul atau
// deskripsi misi: kata-kata di luar kata misi hampir tidak ada.
func hanyaSalinanMisi(kata []string, title, description string) bool {
	baru := kataBaru(kata, title, description)
	// Tidak ada kata baru sama sekali, atau kata barunya kurang dari sepertiga.
	return baru == 0 || baru*3 < len(kata)
}

// kataBaru menghitung kata catatan yang tidak muncul di judul/deskripsi misi.
func kataBaru(kata []string, title, description string) int {
	acuan := map[string]struct{}{}
	for _, k := range pisahKata(title + " " + description) {
		acuan[k] = struct{}{}
	}
	baru := 0
	for _, k := range kata {
		if _, ada := acuan[k]; !ada {
			baru++
		}
	}
	return baru
}

// menyalinJudulUtuh menandai judul misi yang muncul apa adanya di catatan.
func menyalinJudulUtuh(kata []string, title string) bool {
	judul := pisahKata(title)
	if len(judul) < 3 || len(judul) > len(kata) {
		return false
	}
	for i := 0; i+len(judul) <= len(kata); i++ {
		sama := true
		for j := range judul {
			if kata[i+j] != judul[j] {
				sama = false
				break
			}
		}
		if sama {
			return true
		}
	}
	return false
}

// kataPengisi adalah kata yang tidak membawa isi bukti: kata ganti, kata
// sambung, klaim selesai, dan pujian kosong. Catatan yang isinya hanya kata
// seperti ini adalah klaim generik, bukan cerita pengerjaan.
var kataPengisi = buatSet(`saya aku kami kita dia mereka kamu anda sudah telah selesai beres
berhasil melakukan mengerjakan menyelesaikan menuntaskan misi tugas ini itu tersebut dengan
dan atau tapi tetapi karena jadi lalu kemudian setelah saat ketika hari sangat sekali banget
amat terlalu cukup lumayan baik bagus hebat mantap keren seru menyenangkan asyik luar biasa
sungguh benar memang juga pun saja hanya cuma masih lagi akan ingin mau bisa dapat harus perlu
untuk dari ke di pada dalam oleh tentang seperti agar supaya yang adalah ialah merupakan
terasa merasa rasanya pagi siang sore malam tadi kemarin semalam barusan ya dong sih kok deh
nih tuh loh aja gimana pokoknya intinya akhirnya awalnya mulanya nanti besok oke okelah ok
baiklah siap bakal hendak berencana rencananya rencana janji pengen pengin kelar rampung tuntas`)

// kataIsi menghitung kata yang membawa isi: bukan kata pengisi, bukan angka
// atau satuan semata.
func kataIsi(kata []string) int {
	isi := 0
	for _, k := range kata {
		if kataPengisi[k] || kataJumlah[k] || kataWaktu[k] || hanyaAngka(k) {
			continue
		}
		isi++
	}
	return isi
}

func hanyaAngka(k string) bool {
	for _, r := range k {
		if !unicode.IsDigit(r) {
			return false
		}
	}
	return len(k) > 0
}

// Empat jenis rincian konkret. Catatan bukti yang nyata hampir selalu memuat
// minimal satu; yang kuat memuat minimal dua. Daftarnya sengaja luas (semua
// dimensi misi: jiwa, raga, harta, ilmu, karma) supaya bukti jujur yang
// sederhana tidak ikut tertolak — yang disaring adalah klaim tanpa rincian
// sama sekali, bukan gaya bahasa pengguna.
var (
	// kataJumlah: bilangan dan satuan hitungan.
	kataJumlah = buatSet(`satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas
	belas puluh ratus ribu juta setengah seperempat kali gelas halaman baris poin langkah
	putaran set repetisi kg km meter persen rupiah lembar butir buah ekor bab ayat
	surat juz rakaat rakaatnya menitnya jamnya detiknya kalinya gelasnya halamannya`)
	// kataWaktu: kapan atau berapa lama.
	kataWaktu = buatSet(`pagi siang sore malam subuh tadi kemarin semalam barusan menit jam
	detik minggu bulan sebelum sesudah senja fajar dinihari sekarang`)
	// kataTempatOrangBenda: di mana, bersama siapa, memakai apa, bagian tubuh mana.
	kataTempatOrangBenda = buatSet(`rumah kamar dapur lapangan sekolah kantor masjid gereja
	taman jalan kompleks kampung pasar warung toko perpustakaan kelas meja kursi piring buku
	ponsel hp laptop sepeda motor tangga lantai halaman teras balkon sungai pantai gunung
	ibu ayah bapak mama papa adik kakak teman sahabat guru tetangga anak istri suami pacar
	dada tangan kaki perut punggung bahu lengan paha betis kepala mata mulut hidung jantung
	napas badan tubuh otot sendi lutut siku uang dompet tabungan celengan bekal makanan nasi
	sayur buah kopi teh susu roti telur ayam ikan daging air video lagu musik film aplikasi
	catatan jurnal doa dzikir sholat salat ibadah alquran quran injil kasur bantal selimut
	pakaian baju sepatu tas kunci pintu jendela cermin timbangan matras karpet sajadah`)
	// kataHasilRasa: hasil atau rasa yang dialami sesudah mengerjakan.
	kataHasilRasa = buatSet(`sakit pegal capek lelah keringatan berkeringat tenang lega senang
	bahagia kenyang haus lapar paham mengerti hafal bersih rapi ngantuk segar sesak gemetar
	bergetar panas dingin hangat nyaman rileks fokus semangat bangga syukur bersyukur terharu
	menangis tertawa pusing mual nyeri kram tegang kaku lentur berdebar degdegan gatal perih
	lecet memar bengkak ringan berat kuat lemah ngosngosan terengah engah sehat bugar plong`)
)

// jenisRincian menghitung berapa jenis rincian konkret yang ada di catatan
// (0–4): jumlah, waktu, tempat/orang/benda, hasil/rasa.
func jenisRincian(kata []string) int {
	adaJumlah, adaWaktu, adaTempat, adaHasil := false, false, false, false
	for _, k := range kata {
		if hanyaAngka(k) || kataJumlah[k] {
			adaJumlah = true
		}
		if kataWaktu[k] {
			adaWaktu = true
		}
		if kataTempatOrangBenda[k] {
			adaTempat = true
		}
		if kataHasilRasa[k] {
			adaHasil = true
		}
	}
	jumlah := 0
	for _, ada := range []bool{adaJumlah, adaWaktu, adaTempat, adaHasil} {
		if ada {
			jumlah++
		}
	}
	return jumlah
}

// kataUmumMisi adalah kata yang sering muncul di judul/deskripsi misi tetapi
// tidak membuktikan kaitan apa pun bila disebut di catatan.
var kataUmumMisi = buatSet(`hari ini itu yang dan dengan untuk selesai penting boleh harus
kamu satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas belas puluh
ratus ribu menit jam detik kali pagi siang sore malam sebelum sesudah setiap minimal
maksimal jangan tidak ada bisa dapat lalu kemudian saat ketika dalam pada dari atau juga
lebih kurang sangat sekali lagi masih sudah akan ingin mau perlu coba lakukan kerjakan`)

// adaKaitanMisi menandai catatan yang menyebut kata isi misi (mis. "push up"
// untuk misi "Dua puluh push-up", "baca" untuk "membaca"). Pencocokannya
// longgar terhadap imbuhan sederhana; sinonim yang tidak tertangkap di sini
// bukan ditolak — catatan itu diteruskan ke penilai AI yang memahami makna.
func adaKaitanMisi(kata []string, title, description string) bool {
	isiMisi := map[string]struct{}{}
	for _, k := range pisahKata(title + " " + description) {
		if len(k) < 3 && k != "up" {
			continue
		}
		if kataUmumMisi[k] || hanyaAngka(k) {
			continue
		}
		isiMisi[k] = struct{}{}
	}
	for _, k := range kata {
		if kataUmumMisi[k] || kataPengisi[k] {
			continue
		}
		for m := range isiMisi {
			if kataNyambung(k, m) {
				return true
			}
		}
	}
	// Hasil khas yang memang tujuan misinya juga kaitan: bukti napas yang
	// menyebut segar/sehat/tenang sesudahnya nyambung walau kata "napas"
	// tidak disebut. Tanpa ini bukti jujur bergantung penuh pada penilai AI.
	for _, kelompok := range kelompokSinonimMisi {
		misiCocok, buktiCocok := false, false
		for m := range isiMisi {
			if kelompok[m] {
				misiCocok = true
			}
		}
		if !misiCocok {
			continue
		}
		for _, k := range kata {
			if kelompok[k] {
				buktiCocok = true
			}
		}
		if buktiCocok {
			return true
		}
	}
	return false
}

// kelompokSinonimMisi menghubungkan kata misi dengan hasil khasnya.
var kelompokSinonimMisi = []map[string]bool{
	buatSet(`napas bernapas pernapasan segar sehat tenang rileks lega plong bugar`),
	buatSet(`tidur terlelap ngantuk segar bugar pulas`),
	buatSet(`meditasi dzikir doa tenang lega syukur rileks`),
}

// kataNyambung mencocokkan dua kata dengan toleransi imbuhan: sama persis,
// satu mengandung yang lain ("membaca"–"baca", "berlari"–"lari"), atau akar
// katanya sama sesudah imbuhan umum dibuang ("menulis"–"tulis" tidak
// tertangkap di sini dan memang diserahkan ke AI).
func kataNyambung(a, b string) bool {
	if a == b {
		return true
	}
	if len(a) >= 4 && len(b) >= 4 && (strings.Contains(a, b) || strings.Contains(b, a)) {
		return true
	}
	akarA, akarB := akarKata(a), akarKata(b)
	return len(akarA) >= 4 && akarA == akarB
}

var awalanKata = []string{"meng", "meny", "peng", "peny", "mem", "men", "pem", "pen", "ber", "ter", "per", "me", "di", "ke", "se", "pe"}
var akhiranKata = []string{"kannya", "kan", "nya", "lah", "kah", "an", "ku", "mu", "i"}

func akarKata(k string) string {
	for _, aw := range awalanKata {
		if strings.HasPrefix(k, aw) && len(k)-len(aw) >= 3 {
			k = k[len(aw):]
			break
		}
	}
	for _, ak := range akhiranKata {
		if strings.HasSuffix(k, ak) && len(k)-len(ak) >= 3 {
			k = k[:len(k)-len(ak)]
			break
		}
	}
	return k
}

// buatSet menyusun himpunan kata dari daftar yang dipisah spasi/baris baru.
func buatSet(daftar string) map[string]bool {
	set := map[string]bool{}
	for _, k := range strings.Fields(daftar) {
		set[k] = true
	}
	return set
}

// bacaGambarBukti membaca foto bukti dari penyimpanan unggahan (Supabase
// Storage bila aktif, folder lokal bila belum) supaya bisa dikirim ke Soul
// Arbiter untuk benar-benar dilihat.
//
// Nama berkas diperiksa dengan pola ketat (hanya UUID + ekstensi gambar yang
// diizinkan), jadi permintaan tidak bisa dipakai membaca berkas lain di server.
func (h *Handler) bacaGambarBukti(ctx context.Context, url string) (ai.ImagePart, error) {
	nama := strings.TrimPrefix(url, "/uploads/")
	if !polaNamaGambar.MatchString(nama) {
		return ai.ImagePart{}, fmt.Errorf("nama gambar tidak sesuai pola")
	}

	gambar, err := h.ambilGambar(ctx, nama)
	if err != nil {
		return ai.ImagePart{}, err
	}
	defer gambar.Isi.Close()

	// Dibaca paling banyak satu byte di atas batas, supaya gambar yang
	// entah bagaimana lebih besar dari batas unggahan tidak memenuhi memori.
	isi, err := io.ReadAll(io.LimitReader(gambar.Isi, maksUkuranGambar+1))
	if err != nil {
		return ai.ImagePart{}, err
	}
	if len(isi) == 0 || len(isi) > maksUkuranGambar {
		return ai.ImagePart{}, fmt.Errorf("ukuran gambar tidak wajar")
	}
	return ai.ImagePart{MIME: gambar.Tipe, Data: isi}, nil
}
