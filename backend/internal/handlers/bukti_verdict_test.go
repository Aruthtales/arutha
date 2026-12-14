package handlers

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/aruthtale/arutha/backend/internal/ai"
	"github.com/aruthtale/arutha/backend/internal/config"
	dbgen "github.com/aruthtale/arutha/backend/internal/db"
)

// penyediaUjiBukti adalah penyedia AI tiruan untuk menguji penilaian bukti
// tanpa jaringan: bisa menggantung, gagal, atau menjawab teks tertentu.
type penyediaUjiBukti struct {
	nama   string
	delay  time.Duration
	text   string
	err    error
	vision bool
	calls  atomic.Int64
}

func (p *penyediaUjiBukti) Name() string    { return p.nama }
func (p *penyediaUjiBukti) Available() bool { return true }
func (p *penyediaUjiBukti) BisaGambar() bool {
	return p.vision
}

func (p *penyediaUjiBukti) Generate(ctx context.Context, _ ai.Request) (ai.Response, error) {
	p.calls.Add(1)
	if p.delay > 0 {
		select {
		case <-time.After(p.delay):
		case <-ctx.Done():
			return ai.Response{}, ctx.Err()
		}
	}
	if p.err != nil {
		return ai.Response{}, p.err
	}
	return ai.Response{Text: p.text, Provider: p.nama, Model: "uji"}, nil
}

func handlerUjiBukti(providers ...ai.Provider) *Handler {
	pool := ai.NewPool(providers, ai.NewCache(time.Minute, nil), 3, 25*time.Second, 35*time.Second, nil)
	return &Handler{AI: pool}
}

func misiPushUp() dbgen.AruthaQuestLog {
	return dbgen.AruthaQuestLog{
		Title:       "Dua puluh push-up",
		Description: pgtype.Text{String: "Dua puluh push-up hari ini. Boleh dicicil lima-lima, yang penting selesai.", Valid: true},
		Type:        "daily",
	}
}

const buktiScreenshot = "setelah saya melakukan push up badan saya terasa sakit di bagian dada dan juga tangan"

// Bukti teks yang kuat tidak boleh menunggu AI sama sekali — inilah kasus
// screenshot yang dulu menggantung 30+ detik di jalur penglihatan.
func TestPeriksaBuktiKuatTanpaMenungguAI(t *testing.T) {
	lambat := &penyediaUjiBukti{nama: "lambat", delay: 30 * time.Second, err: errors.New("menggantung")}
	h := handlerUjiBukti(lambat)

	mulai := time.Now()
	v := h.periksaBukti(context.Background(), misiPushUp(), buktiScreenshot, "")
	lewat := time.Since(mulai)

	if !v.Approved {
		t.Fatalf("bukti kuat seharusnya diterima: %+v", v)
	}
	if v.Sumber != "aturan" {
		t.Fatalf("bukti kuat dinilai aturan lokal, bukan %q", v.Sumber)
	}
	if lambat.calls.Load() != 0 {
		t.Fatalf("AI tidak boleh dipanggil untuk bukti kuat, ternyata %d kali", lambat.calls.Load())
	}
	if lewat > time.Second {
		t.Fatalf("bukti kuat berlarut %v, seharusnya seketika", lewat)
	}
}

// Bukti teks yang meragukan dinilai lewat jalur teks biasa: penyedia yang
// tidak bisa melihat gambar pun boleh ikut, tidak seperti jalur lama yang
// membatasi ke penyedia penglihat saja.
func TestPeriksaBuktiLemahDinilaiPenyediaTeks(t *testing.T) {
	teks := &penyediaUjiBukti{
		nama:   "teks-saja",
		vision: false,
		text:   `{"approved":true,"image_match":true,"feedback":"Bukti diterima."}`,
	}
	h := handlerUjiBukti(teks)

	v := h.periksaBukti(context.Background(), misiPushUp(),
		"saya sudah menyelesaikan push up tadi pagi dengan baik", "")

	if !v.Approved || v.Sumber != "ai" {
		t.Fatalf("ingin diterima oleh AI teks, dapat %+v", v)
	}
	if teks.calls.Load() != 1 {
		t.Fatalf("penyedia teks harus dipanggil sekali, ternyata %d", teks.calls.Load())
	}
}

// Bukti pendek yang sangat padat adalah bukti kuat: selesai berdasar aturan
// lokal tanpa memanggil AI sama sekali, jadi AI yang menggantung pun tidak
// menahan pengguna.
func TestPeriksaBuktiPendekPadatKuatTanpaAI(t *testing.T) {
	menggantung := &penyediaUjiBukti{nama: "menggantung", delay: 30 * time.Second, text: "tak akan sampai"}
	h := handlerUjiBukti(menggantung)

	mulai := time.Now()
	v := h.periksaBukti(context.Background(), misiPushUp(), "push up 20 kali dada pegal sekali", "")
	lewat := time.Since(mulai)

	if !v.Approved {
		t.Fatalf("bukti pendek padat seharusnya diterima: %+v", v)
	}
	if v.Sumber != "aturan" {
		t.Fatalf("ingin sumber aturan, dapat %q", v.Sumber)
	}
	if menggantung.calls.Load() != 0 {
		t.Fatalf("AI tidak boleh dipanggil untuk bukti kuat, ternyata %d kali", menggantung.calls.Load())
	}
	if lewat > time.Second {
		t.Fatalf("penilaian berlarut %v, seharusnya seketika", lewat)
	}
}

func misiTidur() dbgen.AruthaQuestLog {
	return dbgen.AruthaQuestLog{
		Title:       "Tidur sebelum jam sebelas",
		Description: pgtype.Text{String: "Tidur sebelum jam sebelas malam ini.", Valid: true},
		Type:        "daily",
	}
}

// Kasus persis temuan Zennn: "okelah nanti saya tidur jam @0" untuk misi
// "Tidur sebelum jam sebelas" sempat diterima +35 XP saat AI mati. Sekarang
// janji masa depan itu ditolak aturan lokal sebelum AI dipanggil — bahkan
// bila AI hidup dan akan meloloskannya.
func TestPeriksaBuktiKasusScreenshotJanjiDitolak(t *testing.T) {
	pelolos := &penyediaUjiBukti{
		nama: "pelolos",
		text: `{"approved":true,"image_match":true,"feedback":"Bukti diterima."}`,
	}
	h := handlerUjiBukti(pelolos)

	v := h.periksaBukti(context.Background(), misiTidur(), "okelah nanti saya tidur jam @0", "")

	if v.Approved {
		t.Fatalf("janji masa depan tidak boleh diterima: %+v", v)
	}
	if v.Sumber != "aturan" || !strings.Contains(v.Feedback, "janji") {
		t.Fatalf("ingin ditolak aturan dengan alasan janji, dapat %+v", v)
	}
	if pelolos.calls.Load() != 0 {
		t.Fatalf("AI tidak boleh dipanggil untuk janji yang sudah pasti ditolak, ternyata %d kali", pelolos.calls.Load())
	}
}

// Bukti lemah yang nyambung dan berincian tetapi belum kuat TIDAK boleh
// diterima dulu saat AI mati/jawaban rusak/tidak ada AI: ditolak sementara,
// XP tidak cair, pengguna diminta mencoba lagi. Inilah celah yang dulu
// meloloskan bukti asal-asalan dengan pesan "aku terima dulu".
func TestPeriksaBuktiAIMatiBuktiLemahDitolakSementara(t *testing.T) {
	// Nyambung (tidur) + tiga jenis rincian (jam sepuluh, malam, kamar),
	// tetapi pendek dan kata isinya tipis: lolos lokal, belum kuat.
	buktiLemah := "saya tidur jam sepuluh malam di kamar"
	if h := analisisBukti(buktiLemah, misiTidur().Title, misiTidur().Description.String); !h.lolos || h.kuat {
		t.Fatalf("prasyarat tes: bukti harus lolos tetapi belum kuat, dapat %+v", h)
	}

	kasus := []struct {
		nama string
		h    *Handler
	}{
		{"AI mati", handlerUjiBukti(&penyediaUjiBukti{nama: "mati", err: errors.New("tidak terjangkau")})},
		{"jawaban AI rusak", handlerUjiBukti(&penyediaUjiBukti{nama: "rusak", text: "tentu saja boleh, silakan"})},
		{"tanpa AI", &Handler{}},
	}
	for _, k := range kasus {
		v := k.h.periksaBukti(context.Background(), misiTidur(), buktiLemah, "")
		if v.Approved {
			t.Errorf("kasus %q: bukti lemah tidak boleh diterima saat AI tidak bisa menilai: %+v", k.nama, v)
		}
		if !strings.Contains(v.Feedback, "Coba lagi") || !strings.Contains(v.Feedback, "XP-nya belum cair") {
			t.Errorf("kasus %q: pesan harus tolak sementara tanpa XP, dapat %q", k.nama, v.Feedback)
		}
	}
}

// Bukti meragukan yang tidak bisa dipastikan saat AI mati tidak diloloskan
// dan tidak pula dituduh bohong: pengguna diminta mencoba lagi.
func TestPeriksaBuktiAIMatiBuktiMeragukanMintaCobaLagi(t *testing.T) {
	mati := &penyediaUjiBukti{nama: "mati", err: errors.New("tidak terjangkau")}
	h := handlerUjiBukti(mati)

	v := h.periksaBukti(context.Background(), misiPushUp(),
		"tadi pagi saya memasak nasi goreng di dapur sampai kenyang sekali", "")

	if v.Approved {
		t.Fatalf("cerita yang mungkin tidak berhubungan tidak boleh lolos saat AI mati: %+v", v)
	}
	if !strings.Contains(v.Feedback, "Coba lagi") {
		t.Fatalf("pesan harus meminta mencoba lagi, dapat %q", v.Feedback)
	}
}

// Jawaban AI yang rusak bukan alasan meloloskan bukti.
func TestPeriksaBuktiJawabanAIRusakTidakMeloloskan(t *testing.T) {
	rusak := &penyediaUjiBukti{nama: "rusak", text: "tentu saja boleh, silakan"}
	h := handlerUjiBukti(rusak)

	v := h.periksaBukti(context.Background(), misiPushUp(),
		"tadi pagi saya memasak nasi goreng di dapur sampai kenyang sekali", "")

	if v.Approved {
		t.Fatalf("jawaban AI rusak tidak boleh meloloskan bukti: %+v", v)
	}
}

func TestPeriksaBuktiAIMenolak(t *testing.T) {
	penolak := &penyediaUjiBukti{
		nama: "penolak",
		text: `{"approved":false,"image_match":true,"feedback":"Catatanmu belum menyebut push-up-nya."}`,
	}
	h := handlerUjiBukti(penolak)

	v := h.periksaBukti(context.Background(), misiPushUp(),
		"saya sudah menyelesaikan push up tadi pagi dengan baik", "")

	if v.Approved || v.Sumber != "ai" {
		t.Fatalf("ingin ditolak oleh AI, dapat %+v", v)
	}
}

// Foto yang dilampirkan tetapi tidak terbaca tidak boleh dinilai dari
// catatan saja, walau catatannya kuat.
func TestPeriksaBuktiFotoTidakTerbacaDitolak(t *testing.T) {
	prov := &penyediaUjiBukti{nama: "penglihat", vision: true, text: `{"approved":true,"image_match":true,"feedback":"ok"}`}
	h := handlerUjiBukti(prov)

	v := h.periksaBukti(context.Background(), misiPushUp(), buktiScreenshot, "/uploads/bukan-uuid.jpg")

	if v.Approved {
		t.Fatalf("foto tak terbaca tidak boleh lolos: %+v", v)
	}
	if prov.calls.Load() != 0 {
		t.Fatalf("AI tidak boleh dipanggil bila foto tidak terbaca, ternyata %d kali", prov.calls.Load())
	}
}

// Bukti berfoto yang penilai penglihatnya menggantung diputus pada pagar
// waktu foto yang pendek dan diminta mencoba lagi — bukan diloloskan.
func TestPeriksaBuktiFotoTimeoutDitolakSementara(t *testing.T) {
	lama := batasNilaiBuktiFoto
	batasNilaiBuktiFoto = 100 * time.Millisecond
	defer func() { batasNilaiBuktiFoto = lama }()

	dir := t.TempDir()
	nama := "11111111-2222-3333-4444-555555555555.jpg"
	if err := os.WriteFile(filepath.Join(dir, nama), []byte("bukan jpeg sungguhan"), 0o600); err != nil {
		t.Fatal(err)
	}

	menggantung := &penyediaUjiBukti{nama: "penglihat", vision: true, delay: 30 * time.Second, text: "tak akan sampai"}
	h := handlerUjiBukti(menggantung)
	h.Cfg = config.Config{UploadDir: dir}

	mulai := time.Now()
	v := h.periksaBukti(context.Background(), misiPushUp(), buktiScreenshot, "/uploads/"+nama)
	lewat := time.Since(mulai)

	if v.Approved {
		t.Fatalf("foto yang belum terperiksa tidak boleh lolos: %+v", v)
	}
	if lewat > 2*time.Second {
		t.Fatalf("penilaian foto berlarut %v, seharusnya berhenti di pagar waktu foto", lewat)
	}
}

// Foto yang menurut model tidak berhubungan dengan misi menolak bukti,
// walau catatannya kuat.
func TestPeriksaBuktiFotoTidakNyambungDitolak(t *testing.T) {
	dir := t.TempDir()
	nama := "11111111-2222-3333-4444-555555555555.jpg"
	if err := os.WriteFile(filepath.Join(dir, nama), []byte("bukan jpeg sungguhan"), 0o600); err != nil {
		t.Fatal(err)
	}

	penglihat := &penyediaUjiBukti{
		nama:   "penglihat",
		vision: true,
		text:   `{"approved":true,"image_match":false,"feedback":"Fotonya belum berhubungan."}`,
	}
	h := handlerUjiBukti(penglihat)
	h.Cfg = config.Config{UploadDir: dir}

	v := h.periksaBukti(context.Background(), misiPushUp(), buktiScreenshot, "/uploads/"+nama)

	if v.Approved {
		t.Fatalf("foto tidak nyambung harus menolak bukti: %+v", v)
	}
}
