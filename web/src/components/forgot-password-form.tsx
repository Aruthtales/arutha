"use client";

import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [terkirim, setTerkirim] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const bersih = email.trim();
    if (!bersih || !bersih.includes("@")) {
      setError("Masukkan alamat email yang valid");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await api.forgotPassword(bersih);
      setTerkirim(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengirim permintaan, coba lagi nanti.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="kaca-auth w-full p-5 sm:p-8">
      <div className="mb-6">
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-[rgba(198,164,99,.35)] bg-white/[.045] text-[#c6a463]">
          <Mail className="h-6 w-6" aria-hidden />
        </div>
        <p className="text-[11px] font-bold tracking-[.22em] text-[#c6a463] uppercase">
          Pemulihan akun
        </p>
        <h1 className="font-cormorant mt-2 text-[28px] leading-[1.1] sm:text-[32px] font-semibold text-[#ede9de]">
          Lupa Kata Sandi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#a9abc0]">
          Masukkan email terdaftarmu untuk menerima tautan pemulihan kata sandi.
        </p>
      </div>

      {terkirim ? (
        <div className="space-y-4">
          <div className="rounded-[13px] border border-ilmu/30 bg-ilmu/10 p-4 text-sm text-[#cfe3dc]">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ilmu" aria-hidden />
              <div>
                <p className="font-semibold text-[#ede9de]">Instruksi Terkirim!</p>
                <p className="mt-1 leading-relaxed text-[#cfe3dc]/90">
                  Jika alamat email <span className="font-medium text-[#ede9de]">{email}</span> terdaftar,
                  kami telah mengirimkan tautan reset kata sandi. Periksa juga folder <em>Spam</em> bila
                  belum muncul.
                </p>
              </div>
            </div>
          </div>

          <Link href="/login" className="block w-full">
            <Button variant="outline" className="min-h-12 w-full rounded-[13px] border-white/[.16] bg-white/[.05] text-[#ede9de] hover:border-white/25 hover:bg-white/[.09]">
              <ArrowLeft className="h-4 w-4" />
              Kembali ke halaman masuk
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Alamat Email"
            className="h-12 rounded-[13px] bg-white/[.04] text-base text-[#ede9de] placeholder:text-[#7e8099] focus:border-[#8d7fc4] focus:ring-[#6a5bb5]/35 sm:text-sm"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error ?? undefined}
          />

          <Button type="submit" size="lg" loading={loading} className="min-h-12 w-full rounded-[13px] bg-[#6a5bb5] text-[15px] font-bold text-[#f2efff] shadow-[0_12px_28px_rgba(70,56,150,.35),inset_0_1px_0_rgba(255,255,255,.18)] hover:bg-[#7566c2]">
            Kirim tautan pemulihan
          </Button>

          <div className="text-center">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-xs text-[#a9abc0] transition hover:text-[#ede9de]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke halaman masuk
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
