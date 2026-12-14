"use client";

import { ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sukses, setSukses] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token) {
    return (
      <div className="kaca-auth w-full p-5 sm:p-8">
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-bahaya/35 bg-bahaya/10 text-bahaya">
          <KeyRound className="h-6 w-6" aria-hidden />
        </div>
        <p className="text-[11px] font-bold tracking-[.22em] text-[#c6a463] uppercase">
          Pemulihan akun
        </p>
        <h1 className="font-cormorant mt-2 text-[28px] leading-[1.1] sm:text-[32px] font-semibold text-[#ede9de]">
          Tautan Tidak Valid
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#a9abc0]">
          Tautan pemulihan ini tidak memuat token yang sah atau sudah tidak lengkap. Silakan minta tautan baru.
        </p>
        <Link href="/forgot-password" className="mt-6 block w-full">
          <Button variant="outline" className="min-h-12 w-full rounded-[13px] border-white/[.16] bg-white/[.05] text-[#ede9de] hover:border-white/25 hover:bg-white/[.09]">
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
        token,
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
    <div className="kaca-auth w-full p-5 sm:p-8">
      <div className="mb-6">
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-[rgba(198,164,99,.35)] bg-white/[.045] text-[#c6a463]">
          <KeyRound className="h-6 w-6" aria-hidden />
        </div>
        <p className="text-[11px] font-bold tracking-[.22em] text-[#c6a463] uppercase">
          Pemulihan akun
        </p>
        <h1 className="font-cormorant mt-2 text-[28px] leading-[1.1] sm:text-[32px] font-semibold text-[#ede9de]">
          Kata Sandi Baru
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#a9abc0]">
          Buat kata sandi baru untuk mengamankan akun Arutha milikmu.
        </p>
      </div>

      {sukses ? (
        <div className="space-y-4">
          <div className="rounded-[13px] border border-ilmu/30 bg-ilmu/10 p-4 text-sm text-[#cfe3dc]">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ilmu" aria-hidden />
              <div>
                <p className="font-semibold text-[#ede9de]">Kata Sandi Berhasil Diperbarui!</p>
                <p className="mt-1 leading-relaxed text-[#cfe3dc]/90">
                  Kamu akan dialihkan ke halaman masuk dalam beberapa detik...
                </p>
              </div>
            </div>
          </div>

          <Link href="/login" className="block w-full">
            <Button size="lg" className="min-h-12 w-full rounded-[13px] bg-[#6a5bb5] text-[15px] font-bold text-[#f2efff] shadow-[0_12px_28px_rgba(70,56,150,.35),inset_0_1px_0_rgba(255,255,255,.18)] hover:bg-[#7566c2]">
              Masuk Sekarang
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Kata Sandi Baru"
            className="h-12 rounded-[13px] bg-white/[.04] text-base text-[#ede9de] placeholder:text-[#7e8099] focus:border-[#8d7fc4] focus:ring-[#6a5bb5]/35 sm:text-sm"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="Minimal 6 karakter."
          />

          <Input
            label="Konfirmasi Kata Sandi Baru"
            className="h-12 rounded-[13px] bg-white/[.04] text-base text-[#ede9de] placeholder:text-[#7e8099] focus:border-[#8d7fc4] focus:ring-[#6a5bb5]/35 sm:text-sm"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {error ? (
            <p
              role="alert"
              className="rounded-[13px] border border-bahaya/40 bg-bahaya/10 px-3.5 py-2.5 text-sm leading-relaxed text-[#eec3c9]"
            >
              {error}
            </p>
          ) : null}

          <Button
            type="submit"
            size="lg"
            loading={loading}
            disabled={!password || password.length < 6 || password !== confirmPassword}
            className="min-h-12 w-full rounded-[13px] bg-[#6a5bb5] text-[15px] font-bold text-[#f2efff] shadow-[0_12px_28px_rgba(70,56,150,.35),inset_0_1px_0_rgba(255,255,255,.18)] hover:bg-[#7566c2]"
          >
            Simpan kata sandi baru
          </Button>

          <div className="text-center">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-xs text-[#a9abc0] transition hover:text-[#ede9de]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Batal dan kembali ke halaman masuk
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
