// Package migrations menyematkan berkas migrasi SQL ke dalam biner backend
// supaya server bisa menerapkan migrasi yang tertunda sendiri saat start.
// Tanpa ini, deploy kode baru ke Railway tidak mengubah skema produksi:
// kode yang membaca kolom baru gagal di semua permintaan (pernah terjadi
// 15 Des 2026 — kolom username_changed_at dari 000021 belum ada di produksi,
// sehingga login Google pengguna lama pun jatuh ke jalur "buat akun baru"
// dan gagal dengan pesan "gagal membuat akun").
package migrations

import "embed"

// FS berisi seluruh berkas migrasi naik (*.up.sql), terurut nama berkas.
//
//go:embed *.up.sql
var FS embed.FS
