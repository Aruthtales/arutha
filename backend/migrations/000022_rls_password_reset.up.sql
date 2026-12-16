-- Nyalakan Row Level Security untuk tabel yang lahir setelah 000017.
--
-- 000017 menyalakan RLS untuk seluruh tabel public yang ada saat itu, dan
-- 000018 mengulang perulangan yang sama untuk arutha_device_token. Tetapi
-- 000019 membuat password_reset_tokens tanpa menyalakan RLS, sehingga
-- Supabase menandainya kritis ("RLS Disabled in Public", email 16 Des 2026):
-- token reset kata sandi bisa dibaca dan ditulis siapa pun yang memegang
-- kunci `anon` lewat PostgREST.
--
-- Perulangan ini sengaja sama persis dengan 000017/000018 — menyalakan RLS
-- di tabel yang sudah menyala tidak berpengaruh apa-apa, jadi migrasi ini
-- sekaligus menutup tabel public mana pun yang mungkin terlewat. Backend
-- menyentuh database sebagai `postgres` (BYPASSRLS) dan web tidak memakai
-- PostgREST, jadi perilaku aplikasi tidak berubah.
--
-- Aturan ke depan: setiap migrasi yang membuat tabel baru WAJIB menyalakan
-- RLS untuk tabel itu di migrasi yang sama.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
