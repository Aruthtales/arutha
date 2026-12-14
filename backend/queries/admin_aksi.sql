-- Kueri tindakan admin.
--
-- Aturan yang dipegang berkas ini:
--
--   * Semua operasi yang menyentuh data orang lain ditulis sebagai SATU
--     pernyataan. Kueri multi-pernyataan tidak dijalankan di dalam transaksi
--     oleh driver, jadi menghapus riwayat lalu memperbarui pengguna sebagai dua
--     kueri terpisah bisa berhenti di tengah dan meninggalkan akun separuh
--     bersih. Versi CTE di bawah atomik tanpa perlu mengurus transaksi.
--
--   * Keputusan pengajuan hanya sah bila statusnya masih 'pending'. Ini ditulis
--     di klausa WHERE, bukan diperiksa lebih dulu di Go: dengan begitu dua
--     admin yang menekan "Setujui" bersamaan tidak bisa memberi hadiah dua
--     kali — yang kedua tidak menemukan baris.
--
--   * Level selalu dihitung di Go (rumusnya satu sumber kebenaran di
--     handlers/helpers.go) lalu dikirim sebagai nilai, sama seperti alur misi.
--
--   * Setiap tabel diberi alias dan setiap kolom hasil ditulis dengan
--     aliasnya. Ini bukan gaya penulisan semata: tabel-tabel di sini saling
--     merujuk lewat foreign key ke arutha_user (id), dan tanpa alias nama
--     `id` menjadi ambigu saat generator kode membaca hasil kueri.

-- ── Pencarian & detail pengguna ───────────────────────────

-- name: CariPenggunaAdmin :many
-- Pencarian bebas untuk kotak cari di dasbor admin. Kata kosong berarti
-- "tampilkan semua", jadi satu kueri melayani kedua keadaan.
SELECT
    u.id,
    u.username,
    COALESCE(u.name, '')::text              AS nama,
    u.email,
    u.role,
    u.level,
    u.xp,
    u.streak,
    COALESCE(u.last_active::text, '')::text AS terakhir_aktif,
    u.created_at,
    (u.onboarded_at IS NOT NULL)::bool      AS sudah_perkenalan,
    COALESCE(c.jiwa, 0)::int                AS jiwa,
    COALESCE(c.raga, 0)::int                AS raga,
    COALESCE(c.harta, 0)::int               AS harta,
    COALESCE(c.ilmu, 0)::int                AS ilmu,
    COALESCE(c.karma, 0)::int               AS karma
FROM arutha_user u
LEFT JOIN character_profile c ON c.user_id = u.id
WHERE sqlc.arg(cari)::text = ''
   OR u.username ILIKE '%' || sqlc.arg(cari)::text || '%'
   OR COALESCE(u.name, '') ILIKE '%' || sqlc.arg(cari)::text || '%'
   OR u.email ILIKE '%' || sqlc.arg(cari)::text || '%'
ORDER BY u.created_at DESC
LIMIT sqlc.arg(batas);

-- name: DetailPenggunaAdmin :one
-- Satu akun lengkap: dipakai untuk membuka panel kelola dan untuk menampilkan
-- keadaan "sebelum" pada catatan tindakan admin.
SELECT
    u.id,
    u.username,
    COALESCE(u.name, '')::text              AS nama,
    u.email,
    u.role,
    u.level,
    u.xp,
    u.streak,
    COALESCE(u.last_active::text, '')::text AS terakhir_aktif,
    u.created_at,
    (u.onboarded_at IS NOT NULL)::bool      AS sudah_perkenalan,
    (SELECT COUNT(*) FROM arutha_talent_roll t
      WHERE t.user_id = u.id AND t.aksi = 'picked')::int     AS jumlah_bakat,
    (SELECT COUNT(*) FROM arutha_quest_log q WHERE q.user_id = u.id)::int AS jumlah_misi,
    (SELECT COUNT(*) FROM arutha_mail m WHERE m.user_id = u.id)::int      AS jumlah_surat
FROM arutha_user u
WHERE u.id = sqlc.arg(pengguna_id);

-- ── Tindakan pada akun ────────────────────────────────────

-- name: SetXPAdmin :one
-- Menulis XP dan level sekaligus. Keduanya dihitung di Go lebih dulu: XP lama
-- dibaca dari basis data, ditambah (atau dikurangi) nilai yang diminta, lalu
-- levelnya diturunkan dari hasil itu. Ditulis sebagai nilai mutlak, bukan
-- `xp + tambah`, supaya XP dan level yang tersimpan tidak pernah berselisih —
-- level di sini bukan kolom turunan yang dihitung basis data, jadi keduanya
-- harus berangkat dari angka yang sama.
UPDATE arutha_user u
SET xp         = sqlc.arg(xp)::int,
    level      = sqlc.arg(level)::int,
    updated_at = now()
WHERE u.id = sqlc.arg(pengguna_id)
RETURNING u.xp, u.level;

-- name: BeriBakatAdmin :one
-- Memberi satu bakat tanpa memakai jatah undian. `sumber = 'admin'` membuat
-- baris ini berada di luar indeks unik (level, urutan) milik gacha, jadi hadiah
-- ini tidak memakan roll pengguna. Bila bakat itu sudah dimiliki, indeks unik
-- parsial (user_id, talent_id) WHERE aksi = 'picked' menolak barisnya dan kueri
-- ini mengembalikan nol baris — pemanggil membacanya sebagai "sudah dimiliki".
INSERT INTO arutha_talent_roll AS t
    (user_id, level, urutan, talent_id, rarity, aksi, sumber, decided_at)
VALUES
    (sqlc.arg(pengguna_id), sqlc.arg(level)::int, 1, sqlc.arg(talent_id),
     sqlc.arg(rarity), 'picked', 'admin', now())
ON CONFLICT DO NOTHING
RETURNING t.talent_id;

-- name: KirimSuratAdmin :one
-- Surat pribadi dari admin ke satu akun.
--
-- `kind` ditulis eksplisit sebagai 'admin'. Sebelumnya kolom ini dibiarkan
-- memakai nilai bawaan ('sistem'), sehingga surat yang ditulis admin sendiri
-- tercatat sebagai pesan sistem — padahal pengguna melihat bedanya.
INSERT INTO arutha_mail AS m (user_id, title, body, kind)
VALUES (sqlc.arg(pengguna_id), sqlc.arg(judul), sqlc.arg(isi), 'admin')
RETURNING m.created_at;

-- name: KirimNotifikasiAdmin :exec
-- Pemberitahuan otomatis bahwa data pengguna baru diubah admin.
--
-- Dibuat terpisah dari KirimSuratAdmin karena asalnya berbeda: surat ditulis
-- admin, sedangkan baris ini ditulis sistem ATAS NAMA tindakan admin. Isinya
-- karena itu menyebut angka yang berubah — pengguna tidak perlu menebak kenapa
-- XP-nya mendadak berbeda, dan tidak perlu menyegarkan halaman untuk tahu.
INSERT INTO arutha_mail (user_id, title, body, kind)
VALUES (sqlc.arg(pengguna_id), sqlc.arg(judul), sqlc.arg(isi), 'admin');

-- name: HapusPenggunaAdmin :exec
-- Menghapus akun. Seluruh baris miliknya ikut terhapus lewat ON DELETE CASCADE
-- pada tabel-tabel terkait, jadi tidak perlu menghapus satu per satu.
DELETE FROM arutha_user u WHERE u.id = sqlc.arg(pengguna_id);

-- name: ResetProgresAdmin :exec
-- Mengembalikan akun ke keadaan "baru mulai" TANPA menghapus akunnya: riwayat
-- misi, laporan, pengajuan, jurnal, obrolan, statistik, refleksi, undian bakat,
-- surat pribadi, tarot, catatan ganti nama, dan penanda tutorial dibuang; XP,
-- level, dan rentetan kembali ke nol; jatah tukar bakat kembali ke jatah awal
-- (1); penanda aktivitas terakhir dan tutorial dikosongkan.
--
-- Lima dimensi TIDAK ditulis 50 di sini. 50 adalah batas MAKSIMUM statistik
-- awal (lihat clampDimensiAwal di onboarding.go), jadi menulis 50 untuk
-- semuanya berarti reset justru menghadiahkan statistik awal tertinggi yang
-- mungkin — itulah bug curangnya. Nilai awal yang benar dihitung pemanggil
-- dari jawaban perkenalan + zodiak pengguna (skorOnboarding, dasar 35 per
-- dimensi) lalu dikirim sebagai parameter, dan tetap dibatasi 5–50 di sini
-- sebagai pagar terakhir.
--
-- Yang TIDAK disentuh: email, kata sandi, nama, tanggal lahir, jawaban
-- perkenalan, arketipe, zodiak, bio, foto profil, perangkat, sesi — dan
-- username_changed_at: mengosongkannya berarti reset bisa dipakai melewati
-- batas ganti pegangan 7 hari. Itu identitas/keamanan akun, bukan kemajuan.
WITH
    hapus_misi AS (DELETE FROM arutha_quest_log q WHERE q.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_laporan AS (DELETE FROM arutha_quest_report r WHERE r.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_pengajuan AS (DELETE FROM arutha_global_quest_submissions s WHERE s.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_jurnal AS (DELETE FROM arutha_mood_journal j WHERE j.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_obrolan AS (DELETE FROM chat_logs cl WHERE cl.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_statistik AS (DELETE FROM stat_history sh WHERE sh.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_refleksi AS (DELETE FROM dimension_reflections dr WHERE dr.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_bakat AS (DELETE FROM arutha_talent_roll t WHERE t.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_surat AS (DELETE FROM arutha_mail m WHERE m.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_tarot AS (DELETE FROM arutha_tarot_draw td WHERE td.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_ganti_nama AS (DELETE FROM arutha_name_change nc WHERE nc.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    hapus_tutorial AS (DELETE FROM arutha_tutorial tu WHERE tu.user_id = sqlc.arg(pengguna_id) RETURNING 1),
    setel_dimensi AS (
        INSERT INTO character_profile AS cp (user_id, jiwa, raga, harta, ilmu, karma)
        VALUES (sqlc.arg(pengguna_id),
                LEAST(50, GREATEST(5, sqlc.arg(jiwa)::int)),
                LEAST(50, GREATEST(5, sqlc.arg(raga)::int)),
                LEAST(50, GREATEST(5, sqlc.arg(harta)::int)),
                LEAST(50, GREATEST(5, sqlc.arg(ilmu)::int)),
                LEAST(50, GREATEST(5, sqlc.arg(karma)::int)))
        ON CONFLICT (user_id) DO UPDATE
          SET jiwa = EXCLUDED.jiwa, raga = EXCLUDED.raga, harta = EXCLUDED.harta,
              ilmu = EXCLUDED.ilmu, karma = EXCLUDED.karma, updated_at = now()
        RETURNING 1)
UPDATE arutha_user u
SET xp = 0, level = 1, streak = 0, last_active = NULL, tutorial_at = NULL,
    reroll_bakat = 1, updated_at = now()
WHERE u.id = sqlc.arg(pengguna_id);

-- ── Misi spesial ──────────────────────────────────────────

-- name: BuatMisiSpesial :one
INSERT INTO arutha_global_quests AS g
    (title, description, type, dimension, xp_reward, min_level, is_active,
     kewajiban_foto, created_by)
VALUES
    (sqlc.arg(judul), sqlc.arg(deskripsi), 'special', sqlc.arg(dimension),
     sqlc.arg(xp_reward)::int, sqlc.arg(min_level)::int, sqlc.arg(aktif)::bool,
     sqlc.arg(kewajiban_foto), sqlc.arg(dibuat_oleh))
RETURNING g.id, g.created_at, g.kewajiban_foto;

-- name: UbahMisiSpesial :one
-- Menyunting misi sekaligus tombol aktif/nonaktif. Misi yang dinonaktifkan
-- hilang dari daftar pengguna tetapi pengajuan lamanya tetap ada.
UPDATE arutha_global_quests g
SET title       = sqlc.arg(judul),
    description = sqlc.arg(deskripsi),
    dimension   = sqlc.arg(dimension),
    xp_reward   = sqlc.arg(xp_reward)::int,
    min_level   = sqlc.arg(min_level)::int,
    is_active   = sqlc.arg(aktif)::bool,
    kewajiban_foto = sqlc.arg(kewajiban_foto)
WHERE g.id = sqlc.arg(misi_id)
RETURNING g.id, g.is_active, g.kewajiban_foto;

-- name: HapusMisiSpesial :exec
DELETE FROM arutha_global_quests g WHERE g.id = sqlc.arg(misi_id);

-- name: DaftarMisiSpesial :many
-- Daftar misi untuk meja admin, lengkap dengan berapa pengajuan yang menunggu.
SELECT
    g.id,
    g.title,
    COALESCE(g.description, '')::text AS deskripsi,
    COALESCE(g.dimension, '')::text   AS dimension,
    g.xp_reward,
    g.min_level,
    g.is_active,
    g.kewajiban_foto,
    g.created_at,
    (SELECT COUNT(*) FROM arutha_global_quest_submissions s
      WHERE s.quest_id = g.id AND s.status = 'pending')::int  AS menunggu,
    (SELECT COUNT(*) FROM arutha_global_quest_submissions s
      WHERE s.quest_id = g.id AND s.status = 'approved')::int AS disetujui
FROM arutha_global_quests g
WHERE g.type = 'special'
ORDER BY g.is_active DESC, g.created_at DESC;

-- ── Pengajuan misi spesial (ACC manual oleh admin) ────────

-- name: JumlahMenungguTinjauan :one
SELECT COUNT(*)::int AS menunggu
FROM arutha_global_quest_submissions s
WHERE s.status = 'pending';

-- name: DaftarPengajuanSpesial :many
-- Antrean tinjauan. `saring` kosong = semua status; selain itu salah satu dari
-- 'pending', 'approved', 'rejected'.
SELECT
    s.id,
    s.status,
    COALESCE(s.proof, '')::text      AS bukti,
    COALESCE(s.proof_image_url, '')::text AS foto_bukti,
    s.created_at,
    s.reviewed_at,
    COALESCE(s.admin_note, '')::text AS catatan_admin,
    s.xp_awarded,
    s.user_id,
    u.username,
    COALESCE(u.name, '')::text       AS nama,
    u.level                          AS level_pengguna,
    s.quest_id,
    g.title                          AS judul_misi,
    g.xp_reward                      AS hadiah_misi,
    COALESCE(g.dimension, '')::text  AS dimension,
    g.min_level                      AS min_level_misi,
    g.kewajiban_foto                 AS kewajiban_foto
FROM arutha_global_quest_submissions s
JOIN arutha_user u          ON u.id = s.user_id
JOIN arutha_global_quests g ON g.id = s.quest_id
WHERE sqlc.arg(saring)::text = '' OR s.status = sqlc.arg(saring)::text
ORDER BY (s.status = 'pending') DESC, s.created_at DESC
LIMIT sqlc.arg(batas);

-- name: PutuskanPengajuan :one
-- Satu-satunya jalan sebuah pengajuan berubah status, SEKALIGUS satu-satunya
-- jalan XP misi spesial cair. Keputusan, penambahan XP, kenaikan dimensi, dan
-- riwayat statistik ditulis dalam SATU pernyataan, jadi tidak ada keadaan
-- "disetujui tetapi hadiahnya hilang" (proses mati di tengah) dan tidak ada
-- hadiah ganda: WHERE status = 'pending' adalah pintunya, hanya pemanggil
-- yang memenangkan transisi itu yang lanjut menerapkan hadiah. Bila barisnya
-- sudah diputus admin lain, kueri mengembalikan nol baris dan pemanggil
-- membacanya sebagai "sudah diputus" (idempoten, bukan hadiah kedua).
--
-- Hadiah dibaca dari misi, bukan dari badan permintaan, dan penolakan selalu
-- mencatat xp_awarded = 0. XP ditambah di tempat (`xp + hadiah`), bukan
-- ditulis sebagai nilai mutlak hasil baca-di-Go, supaya keputusan yang
-- bersamaan dengan pemberian XP lain tidak saling menimpa.
--
-- Level dihitung dari XP akhir dengan rumus yang sama seperti levelForXP di
-- handlers/helpers.go: mencapai level L butuh 750*(L-1) + 125*(L-1)*(L-2) XP.
-- Rumusnya terpaksa ditulis juga di sini karena level harus berubah dalam
-- pernyataan yang sama dengan XP-nya; bila rumus di Go berubah, ubah juga di
-- sini (tes integrasi misi spesial memeriksa keduanya sepakat).
WITH misi AS (
    SELECT s.id, s.user_id, g.title AS judul_misi,
           GREATEST(g.xp_reward, 0) AS xp_reward,
           COALESCE(g.dimension, '')::text AS dimension
    FROM arutha_global_quest_submissions s
    JOIN arutha_global_quests g ON g.id = s.quest_id
    WHERE s.id = sqlc.arg(pengajuan_id) AND s.status = 'pending'
),
diputus AS (
    UPDATE arutha_global_quest_submissions s
    SET status      = sqlc.arg(status),
        admin_note  = sqlc.arg(catatan),
        xp_awarded  = CASE WHEN sqlc.arg(status)::text = 'approved'
                           THEN (SELECT m.xp_reward FROM misi m) ELSE 0 END,
        reviewed_at = now(),
        reviewed_by = sqlc.arg(reviewed_by)
    WHERE s.id IN (SELECT m.id FROM misi m) AND s.status = 'pending'
    RETURNING s.id, s.user_id, s.status, s.xp_awarded, s.quest_id
),
hadiah AS (
    UPDATE arutha_user u
    SET xp = u.xp + d.xp_awarded,
        level = (SELECT MAX(l)::int FROM generate_series(1, 1000) AS l
                 WHERE 750 * (l - 1) + 125 * (l - 1) * (l - 2) <= u.xp + d.xp_awarded),
        updated_at = now()
    FROM diputus d
    WHERE u.id = d.user_id AND d.status = 'approved'
    RETURNING u.id, u.xp, u.level
),
dimensi AS (
    UPDATE character_profile cp
    SET jiwa  = LEAST(100, cp.jiwa  + CASE WHEN m.dimension = 'jiwa'  THEN 1 ELSE 0 END),
        raga  = LEAST(100, cp.raga  + CASE WHEN m.dimension = 'raga'  THEN 1 ELSE 0 END),
        harta = LEAST(100, cp.harta + CASE WHEN m.dimension = 'harta' THEN 1 ELSE 0 END),
        ilmu  = LEAST(100, cp.ilmu  + CASE WHEN m.dimension = 'ilmu'  THEN 1 ELSE 0 END),
        karma = LEAST(100, cp.karma + CASE WHEN m.dimension = 'karma' THEN 1 ELSE 0 END),
        updated_at = now()
    FROM diputus d
    JOIN misi m ON m.id = d.id
    WHERE cp.user_id = d.user_id AND d.status = 'approved' AND m.dimension <> ''
    RETURNING cp.user_id, cp.jiwa, cp.raga, cp.harta, cp.ilmu, cp.karma
),
riwayat AS (
    INSERT INTO stat_history (user_id, dimension, value)
    SELECT d.user_id, m.dimension,
           CASE m.dimension
                WHEN 'jiwa'  THEN dim.jiwa
                WHEN 'raga'  THEN dim.raga
                WHEN 'harta' THEN dim.harta
                WHEN 'ilmu'  THEN dim.ilmu
                WHEN 'karma' THEN dim.karma
           END
    FROM dimensi dim
    JOIN diputus d ON d.user_id = dim.user_id
    JOIN misi m ON m.id = d.id
    RETURNING id
)
SELECT d.id, d.user_id, d.status, d.xp_awarded, d.quest_id,
       COALESCE((SELECT h.xp FROM hadiah h), 0)::int    AS xp_pengguna,
       COALESCE((SELECT h.level FROM hadiah h), 0)::int AS level_pengguna,
       (SELECT m.judul_misi FROM misi m)                 AS judul_misi,
       (SELECT m.dimension FROM misi m)                  AS dimension,
       (SELECT COUNT(*)::int FROM riwayat)               AS riwayat_tercatat
FROM diputus d;

-- ── Sisi pengguna: misi spesial & mengajukan bukti ────────

-- name: MisiSpesialUntukPengguna :many
-- SEMUA misi spesial yang aktif, beserta keadaan pengajuan TERAKHIR pengguna
-- ini (bila ada). Misi yang syarat levelnya belum terpenuhi TETAP dikirim
-- dengan penanda `terkunci` — pengguna berhak tahu misi itu ada dan level
-- berapa yang harus dicapai; yang dikunci hanya pengiriman buktinya (dijaga
-- di AjukanMisiSpesial), bukan keberadaan misinya. Misi nonaktif tidak
-- dikirim sama sekali.
--
-- Pengajuan terakhir diambil lewat LATERAL satu baris: pengguna yang pernah
-- ditolak lalu mengajukan ulang punya dua baris pengajuan, dan JOIN biasa
-- akan menggandakan misinya di daftar.
SELECT
    g.id,
    g.title,
    COALESCE(g.description, '')::text AS deskripsi,
    COALESCE(g.dimension, '')::text   AS dimension,
    g.xp_reward,
    g.min_level,
    g.kewajiban_foto,
    u.level                           AS level_pengguna,
    (g.min_level > u.level)::bool     AS terkunci,
    s.id                              AS pengajuan_id,
    COALESCE(s.status, '')::text      AS status_pengajuan,
    COALESCE(s.admin_note, '')::text  AS catatan_admin,
    COALESCE(s.xp_awarded, 0)::int    AS xp_awarded,
    s.created_at                      AS diajukan_pada,
    s.reviewed_at                     AS diputus_pada,
    COALESCE(s.proof_image_url, '')::text AS foto_bukti
FROM arutha_global_quests g
JOIN arutha_user u ON u.id = sqlc.arg(pengguna_id)
LEFT JOIN LATERAL (
    SELECT s2.id, s2.status, s2.admin_note, s2.xp_awarded,
           s2.created_at, s2.reviewed_at, s2.proof_image_url
    FROM arutha_global_quest_submissions s2
    WHERE s2.quest_id = g.id AND s2.user_id = sqlc.arg(pengguna_id)
    ORDER BY s2.created_at DESC, s2.id DESC
    LIMIT 1
) s ON true
WHERE g.type = 'special'
  AND g.is_active
ORDER BY terkunci ASC,
         (COALESCE(s.status, '') IN ('pending', 'approved')) ASC,
         g.created_at DESC;

-- name: CekMisiSpesialPengajuan :one
-- Keadaan misi + pengguna sebelum pengajuan dikirim, untuk membedakan pesan
-- galatnya: tidak ada/nonaktif, level belum cukup, masih menunggu, atau
-- sudah disetujui. Ini hanya untuk pesan yang jelas — penjaga yang
-- sesungguhnya ada di WHERE AjukanMisiSpesial, jadi perlombaan dua
-- permintaan tetap aman walau pemeriksaan ini dilewati.
SELECT
    g.is_active,
    g.min_level,
    g.kewajiban_foto,
    u.level AS level_pengguna,
    EXISTS (SELECT 1 FROM arutha_global_quest_submissions s
            WHERE s.quest_id = g.id AND s.user_id = u.id
              AND s.status = 'pending')::bool  AS ada_menunggu,
    EXISTS (SELECT 1 FROM arutha_global_quest_submissions s
            WHERE s.quest_id = g.id AND s.user_id = u.id
              AND s.status = 'approved')::bool AS ada_disetujui
FROM arutha_global_quests g
JOIN arutha_user u ON u.id = sqlc.arg(pengguna_id)
WHERE g.id = sqlc.arg(quest_id) AND g.type = 'special';

-- name: AjukanMisiSpesial :one
-- Mengajukan bukti ke antrean tinjauan admin. Bukti TIDAK dinilai AI dan
-- TIDAK memberi XP di sini: barisnya lahir berstatus 'pending' dan hanya
-- PutuskanPengajuan (khusus admin) yang bisa mengubahnya.
--
-- Seluruh syarat ditulis di WHERE, bukan diperiksa di Go saja, supaya tidak
-- bisa ditembus permintaan yang disunting atau yang datang bersamaan:
-- misi harus ada, berjenis spesial, aktif, dan level pengguna mencukupi;
-- pengguna tidak boleh punya pengajuan yang masih menunggu (anti antrean
-- kembar) maupun yang sudah disetujui (hadiahnya sudah cair sekali —
-- mengajukan lagi berarti memanen XP yang sama dua kali). Pengajuan yang
-- DITOLAK tidak menghalangi: pengguna boleh mencoba lagi dengan bukti yang
-- lebih baik. Indeks unik parsial 'pending' dan 'approved' menjadi pagar
-- terakhirnya lewat ON CONFLICT DO NOTHING.
INSERT INTO arutha_global_quest_submissions AS s (quest_id, user_id, proof, proof_image_url)
SELECT g.id, u.id, sqlc.arg(bukti), NULLIF(sqlc.arg(foto_bukti)::text, '')
FROM arutha_global_quests g
JOIN arutha_user u ON u.id = sqlc.arg(pengguna_id)
WHERE g.id = sqlc.arg(quest_id)
  AND g.type = 'special'
  AND g.is_active
  AND g.min_level <= u.level
  AND (g.kewajiban_foto <> 'wajib' OR sqlc.arg(foto_bukti)::text <> '')
  AND NOT EXISTS (SELECT 1 FROM arutha_global_quest_submissions s2
                  WHERE s2.quest_id = g.id AND s2.user_id = u.id
                    AND s2.status IN ('pending', 'approved'))
ON CONFLICT DO NOTHING
RETURNING s.id, s.status, s.created_at, COALESCE(s.proof_image_url, '')::text AS foto_bukti;

-- ── Jejak tindakan ────────────────────────────────────────

-- name: CatatTindakanAdmin :exec
INSERT INTO arutha_admin_action (actor_id, target_id, aksi, detail)
VALUES (sqlc.arg(actor_id), sqlc.arg(target_id), sqlc.arg(aksi), sqlc.arg(detail));

-- name: RiwayatTindakanAdmin :many
-- Jejak terakhir, untuk bagian "Riwayat" di dasbor admin.
SELECT
    a.id,
    a.aksi,
    a.detail,
    a.created_at,
    a.target_id,
    COALESCE(pelaku.username, '(akun dihapus)')::text  AS pelaku,
    COALESCE(sasaran.username, '(akun dihapus)')::text AS sasaran
FROM arutha_admin_action a
LEFT JOIN arutha_user pelaku  ON pelaku.id = a.actor_id
LEFT JOIN arutha_user sasaran ON sasaran.id = a.target_id
ORDER BY a.created_at DESC
LIMIT sqlc.arg(batas);

-- name: HadiahPengajuan :one
-- Keperluan memutus satu pengajuan: hadiah dan dimensinya diambil dari MISI,
-- bukan dari badan permintaan. Admin yang menyetujui tidak bisa menaikkan
-- hadiahnya sendiri lewat permintaan yang disunting.
SELECT
    s.user_id,
    s.status,
    s.xp_awarded,
    g.xp_reward,
    COALESCE(g.dimension, '')::text AS dimension,
    g.title                         AS judul_misi
FROM arutha_global_quest_submissions s
JOIN arutha_global_quests g ON g.id = s.quest_id
WHERE s.id = sqlc.arg(pengajuan_id);
