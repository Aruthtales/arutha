package handlers

import (
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/aruthtale/arutha/backend/internal/content"
)

func tanggalWIB(y int, m time.Month, d int) time.Time {
	return time.Date(y, m, d, 10, 0, 0, 0, content.ZonaArutha())
}

func tanggalAktif(t time.Time) pgtype.Date {
	return pgtype.Date{Time: t, Valid: true}
}

func TestStreakBerlaku(t *testing.T) {
	hari := tanggalWIB(2026, 10, 14)

	kasus := []struct {
		nama   string
		streak int32
		aktif  pgtype.Date
		ingin  int32
	}{
		{"aktif hari ini — rentetan tetap", 100, tanggalAktif(hari), 100},
		{"aktif kemarin — masih berlaku (masa tenggang)", 100, tanggalAktif(hari.AddDate(0, 0, -1)), 100},
		{"dua hari lalu — hangus", 100, tanggalAktif(hari.AddDate(0, 0, -2)), 0},
		{"lama tidak aktif — hangus", 57, tanggalAktif(hari.AddDate(0, 0, -30)), 0},
		{"belum pernah aktif — nol", 12, pgtype.Date{}, 0},
	}
	for _, k := range kasus {
		if hasil := streakBerlaku(k.streak, k.aktif, hari); hasil != k.ingin {
			t.Errorf("%s: streak %d jadi %d, seharusnya %d", k.nama, k.streak, hasil, k.ingin)
		}
	}
}

func TestStreakDiklaimHariIni(t *testing.T) {
	hari := tanggalWIB(2026, 10, 14)
	if !streakDiklaimHariIni(tanggalAktif(hari), hari) {
		t.Error("aktif hari ini seharusnya terbaca sudah diklaim")
	}
	if streakDiklaimHariIni(tanggalAktif(hari.AddDate(0, 0, -1)), hari) {
		t.Error("aktif kemarin tidak boleh terbaca sudah diklaim hari ini")
	}
	if streakDiklaimHariIni(pgtype.Date{}, hari) {
		t.Error("tanpa aktivitas tidak boleh terbaca sudah diklaim")
	}
}

// Kasus persis 15 Des 2026: klaim terakhir 14 Des, pagi 15 Des WIB belum
// klaim, jadi tidak boleh terbaca sudah diklaim. Penjaga SQL-nya memakai
// tanggal WIB dari aplikasi (lihat SetStreak), bukan tanggal UTC database.
func TestStreakPagiWIBBelumDiklaim(t *testing.T) {
	pagi := time.Date(2026, 12, 15, 6, 37, 0, 0, content.ZonaArutha())
	kemarin := tanggalAktif(time.Date(2026, 12, 14, 20, 0, 0, 0, content.ZonaArutha()))
	if streakDiklaimHariIni(kemarin, pagi) {
		t.Error("pagi hari baru tidak boleh terbaca sudah diklaim")
	}
	if selisih, ada := selisihHari(kemarin, pagi); !ada || selisih != 1 {
		t.Errorf("selisih kemarin ke pagi ini = %d, %v; ingin 1, true", selisih, ada)
	}
	// Sesudah klaim hari ini, klaim berulang hari sama tetap terkunci.
	hariIni := tanggalAktif(pagi)
	if !streakDiklaimHariIni(hariIni, pagi.Add(2*time.Hour)) {
		t.Error("klaim berulang hari sama harus terkunci")
	}
	// Batas tengah malam WIB: 23.59 kemarin -> 00.01 hari baru boleh klaim.
	sebelumTengahMalam := time.Date(2026, 12, 14, 23, 59, 0, 0, content.ZonaArutha())
	sesudahTengahMalam := time.Date(2026, 12, 15, 0, 1, 0, 0, content.ZonaArutha())
	if streakDiklaimHariIni(tanggalAktif(sebelumTengahMalam), sesudahTengahMalam) {
		t.Error("lewat tengah malam WIB harus boleh klaim lagi")
	}
}
