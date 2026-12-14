-- Arutha — kewajiban foto misi spesial + batas ganti pegangan (username)
--
-- Tiga kolom baru:
--
--   * arutha_global_quests.kewajiban_foto — mode foto bukti yang dipilih
--     admin saat membuat/menyunting misi spesial:
--       'wajib'       pengajuan tanpa foto ditolak server;
--       'opsional'    foto boleh dilampirkan, boleh tidak;
--       'tidak_perlu' foto tidak diminta.
--     Misi lama mendapat 'opsional': sebelum kolom ini ada, pengajuan misi
--     spesial hanya menuntut bukti tulisan dan foto tidak pernah diminta,
--     jadi 'opsional' mempertahankan perilaku lama tanpa tiba-tiba
--     mengunci pengajuan yang sedang berjalan. Admin bisa mengubahnya
--     kapan pun dari panel.
--
--   * arutha_global_quest_submissions.proof_image_url — referensi foto
--     bukti yang dilampirkan pengguna (jalur /uploads/<uuid>.<ext> dari
--     POST /uploads, pola yang sama dengan bukti misi biasa), supaya admin
--     bisa melihat fotonya di antrean tinjauan. NULL = tanpa foto.
--
--   * arutha_user.username_changed_at — kapan pegangan terakhir diganti.
--     NULL berarti belum pernah diganti lewat jalur ini, sehingga
--     pergantian pertama selalu boleh; sesudah itu server hanya mengizinkan
--     satu pergantian per 7 hari (ditegakkan di WHERE UpdateProfile).
--     Akun lama mulai dari NULL: riwayat pergantian sebelum kolom ini ada
--     tidak tercatat, dan mengarang tanggal untuk mereka hanya akan
--     mengunci orang yang belum tentu baru saja berganti pegangan.

ALTER TABLE arutha_global_quests
    ADD COLUMN IF NOT EXISTS kewajiban_foto TEXT NOT NULL DEFAULT 'opsional'
        CHECK (kewajiban_foto IN ('wajib', 'opsional', 'tidak_perlu'));

ALTER TABLE arutha_global_quest_submissions
    ADD COLUMN IF NOT EXISTS proof_image_url TEXT;

ALTER TABLE arutha_user
    ADD COLUMN IF NOT EXISTS username_changed_at TIMESTAMPTZ;
