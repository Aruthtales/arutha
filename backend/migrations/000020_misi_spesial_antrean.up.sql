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
-- Catatan: duplikat 'approved' lama ditutup otomatis di bawah (bukan
-- dihapus) supaya migrasi tidak menggagalkan start server; jejaknya tetap
-- ada di admin_note untuk diaudit.

-- Pengaman data lama: bila dulu ada pengajuan 'approved' ganda untuk
-- (misi, pengguna) yang sama, indeks unik di bawah akan gagal dibuat dan
-- seluruh migrasi ikut gagal. Pertahankan persetujuan pertama; duplikat
-- berikutnya ditandai 'rejected' dengan catatan, barisnya tidak dihapus
-- supaya jejak keputusannya tetap bisa diaudit admin.
UPDATE arutha_global_quest_submissions s
SET status = 'rejected',
    admin_note = COALESCE(s.admin_note || ' ', '') ||
        '[otomatis] duplikat persetujuan lama ditutup saat migrasi 000020'
WHERE s.status = 'approved'
  AND EXISTS (
      SELECT 1 FROM arutha_global_quest_submissions lain
      WHERE lain.quest_id = s.quest_id
        AND lain.user_id = s.user_id
        AND lain.status = 'approved'
        AND (lain.created_at, lain.id) < (s.created_at, s.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_gqs_satu_disetujui
    ON arutha_global_quest_submissions (quest_id, user_id)
    WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_gqs_terakhir
    ON arutha_global_quest_submissions (quest_id, user_id, created_at DESC);
