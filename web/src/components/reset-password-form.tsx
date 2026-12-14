"use client";

import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import {
  KELAS_INPUT_AUTH,
  KELAS_KARTU_AUTH,
  KELAS_TOMBOL_GARIS_AUTH,
  KELAS_TOMBOL_UTAMA_AUTH,
  KepalaAuth,
  KotakGalatAuth,
  KotakSuksesAuth,
  TautanKembaliMasuk,
} from "./auth-ui";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ResetPasswordForm() {
  const router = useRouter();
  /* Token dibaca dari URL di klien (bukan useSearchParams) supaya formulir
     ter-render server; null = belum dibaca, tampilkan formulirnya dulu. */
  const token = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("token") ?? "",
    () => null,
  );

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sukses, setSukses] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (token === "") {
    return (
      <div className={KELAS_KARTU_AUTH}>
        <KepalaAuth
          ikon={<KeyRound className="h-6 w-6" aria-hidden />}
          ikonBahaya
          eyebrow="Pemulihan akun"
          judul="Tautan Tidak Valid"
          keterangan="Tautan pemulihan ini tidak memuat token yang sah atau sudah tidak lengkap. Silakan minta tautan baru."
        />
        <Link href="/forgot-password" className="mt-4 block w-full">
          <Button variant="outline" className={KELAS_TOMBOL_GARIS_AUTH}>
            Minta Tautan Baru
          </Button>
        </Link>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("Kata sandi minimal 6 karakter");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi tidak cocok");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await api.resetPassword({
        token: token ?? "",
        new_password: password,
      });
      setSukses(true);
      setTimeout(() => {
        router.push("/login");
      }, 2500);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal mengatur ulang kata sandi. Tautan mungkin telah kedaluwarsa.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={KELAS_KARTU_AUTH}>
      <div className="mb-4">
        <KepalaAuth
          ikon={<KeyRound className="h-6 w-6" aria-hidden />}
          eyebrow="Pemulihan akun"
          judul="Kata Sandi Baru"
          keterangan="Buat kata sandi baru untuk mengamankan akun Arutha milikmu."
        />
      </div>

      {sukses ? (
        <div className="space-y-3">
          <KotakSuksesAuth judul="Kata Sandi Berhasil Diperbarui!">
            Kamu akan dialihkan ke halaman masuk dalam beberapa detik...
          </KotakSuksesAuth>

          <Link href="/login" className="block w-full">
            <Button size="lg" className={KELAS_TOMBOL_UTAMA_AUTH}>
              Masuk Sekarang
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <Input
            label="Kata Sandi Baru"
            className={KELAS_INPUT_AUTH}
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="Minimal 6 karakter."
          />

          <Input
            label="Konfirmasi Kata Sandi Baru"
            className={KELAS_INPUT_AUTH}
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error ? <KotakGalatAuth>{error}</KotakGalatAuth> : null}

          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={!password || password.length < 6 || password !== confirmPassword}
            className={KELAS_TOMBOL_UTAMA_AUTH}
          >
            Simpan kata sandi baru
          </Button>

          <TautanKembaliMasuk teks="Batal dan kembali ke halaman masuk" />
        </form>
      )}
    </div>
  );
}
