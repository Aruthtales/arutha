-- Arutha — antrean misi spesial: hadiah hanya cair sekali
--
-- Dua pagar di tingkat basis data untuk alur misi spesial (bukti pengguna
-- masuk antrean 'pending', hanya admin yang menyetujui/menolak, XP cair
-- sesudah disetujui):
--
--   * Satu pengguna hanya boleh punya SATU pengajuan 'approved' per misi.
--     Indeks 'pending' dari migrasi 000012 sudah mencegah antrean kembar,
--     tetapi belum mencegah pengajuan ulang SETELAH disetujui — tanpa pagar
--     ini pengguna bisa mengajukan misi yang sama berulang kali dan memanen
--     XP-nya setiap kali admin menyetujui. Pengajuan 'rejected' sengaja
--     tidak dibatasi: ditolak berarti boleh mencoba lagi dengan bukti yang
--     lebih baik.
--
--   * Indeks (quest_id, user_id, created_at DESC) melayani pembacaan
--     pengajuan TERAKHIR pengguna untuk tiap misi di daftar misi spesial
--     (status menunggu/disetujui/ditolak yang ditampilkan ke pengguna),
--     supaya daftar itu tidak memindai seluruh tabel pengajuan.
--
-- Catatan: bila data lama ternyata sudah punya dua pengajuan 'approved'
-- untuk (misi, pengguna) yang sama, pembuatan indeks unik ini akan gagal —
-- itu disengaja, karena datanya berarti hadiahnya pernah cair dua kali dan
-- harus dibersihkan manual lebih dulu, bukan ditelan diam-diam.

CREATE UNIQUE INDEX IF NOT EXISTS idx_gqs_satu_disetujui
    ON arutha_global_quest_submissions (quest_id, user_id)
    WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_gqs_terakhir
    ON arutha_global_quest_submissions (quest_id, user_id, created_at DESC);
