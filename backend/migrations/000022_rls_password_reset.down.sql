-- Balikkan 000022: matikan Row Level Security hanya di password_reset_tokens
-- (tabel lain dilindungi 000017/000018 dan tidak disentuh di sini).
--
-- Dipakai hanya bila memang ada alasan untuk membuka PostgREST ke klien —
-- setelah kebijakan yang sesuai tabelnya ditulis, bukan sebagai jalan pintas
-- untuk menghapus peringatan Supabase.
ALTER TABLE public.password_reset_tokens DISABLE ROW LEVEL SECURITY;
