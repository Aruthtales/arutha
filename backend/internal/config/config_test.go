package config

import "testing"

func TestTurunkanSupabaseURL(t *testing.T) {
	kasus := []struct {
		nama string
		url  string
		mau  string
	}{
		{
			"pooler transaksi",
			"postgres://postgres.abcdefghijklmnopqrst:kata-sandi@aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres",
			"https://abcdefghijklmnopqrst.supabase.co",
		},
		{
			"pooler sesi",
			"postgresql://postgres.abcdefghijklmnopqrst:kata-sandi@aws-1-us-east-1.pooler.supabase.com:5432/postgres?sslmode=require",
			"https://abcdefghijklmnopqrst.supabase.co",
		},
		{
			"langsung",
			"postgres://postgres:kata-sandi@db.abcdefghijklmnopqrst.supabase.co:5432/postgres",
			"https://abcdefghijklmnopqrst.supabase.co",
		},
		{"lokal", "postgres://arutha:arutha@localhost:5432/arutha?sslmode=disable", ""},
		{"bukan supabase", "postgres://postgres.abcdefghijklmnopqrst:kata-sandi@db.contoh.com:5432/postgres", ""},
		{"ref aneh ditolak", "postgres://postgres.REF-ANEH:kata-sandi@aws-0.pooler.supabase.com:6543/postgres", ""},
		{"bukan url", "://bukan url", ""},
		{"kosong", "", ""},
	}
	for _, k := range kasus {
		if dapat := TurunkanSupabaseURL(k.url); dapat != k.mau {
			t.Errorf("%s: dapat %q, mau %q", k.nama, dapat, k.mau)
		}
	}
}

func TestCORSOriginsSelaluMemuatOriginAplikasi(t *testing.T) {
	t.Setenv("CORS_ORIGINS", "https://arutha.aruthtales.my.id,https://localhost")
	dapat := corsOrigins()
	hitung := map[string]int{}
	for _, o := range dapat {
		hitung[o]++
	}
	for _, mau := range []string{"https://arutha.aruthtales.my.id", "https://localhost", "capacitor://localhost"} {
		if hitung[mau] != 1 {
			t.Errorf("origin %q muncul %d kali, mau tepat 1 (semua: %v)", mau, hitung[mau], dapat)
		}
	}
	if hitung["*"] != 0 {
		t.Errorf("CORS tidak boleh membuka semua origin: %v", dapat)
	}
}
