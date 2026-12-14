"use client";

import { ArrowLeft, Mail } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api-client";
import {
  KELAS_INPUT_AUTH,
  KELAS_KARTU_AUTH,
  KELAS_TOMBOL_GARIS_AUTH,
  KELAS_TOMBOL_UTAMA_AUTH,
  KepalaAuth,
  KotakSuksesAuth,
  TautanKembaliMasuk,
} from "./auth-ui";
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
    <div className={KELAS_KARTU_AUTH}>
      <div className="mb-4">
        <KepalaAuth
          ikon={<Mail className="h-6 w-6" aria-hidden />}
          eyebrow="Pemulihan akun"
          judul="Lupa Kata Sandi"
          keterangan="Masukkan email terdaftarmu untuk menerima tautan pemulihan kata sandi."
        />
      </div>

      {terkirim ? (
        <div className="space-y-3">
          <KotakSuksesAuth judul="Instruksi Terkirim!">
            Jika alamat email <span className="font-medium text-[#ede9de]">{email}</span> terdaftar,
            kami telah mengirimkan tautan reset kata sandi. Periksa juga folder <em>Spam</em> bila
            belum muncul.
          </KotakSuksesAuth>

          <Link href="/login" className="block w-full">
            <Button variant="outline" className={KELAS_TOMBOL_GARIS_AUTH}>
              <ArrowLeft className="h-4 w-4" />
              Kembali ke halaman masuk
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <Input
            label="Alamat Email"
            className={KELAS_INPUT_AUTH}
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error ?? undefined}
          />

          <Button type="submit" size="lg" loading={loading} className={KELAS_TOMBOL_UTAMA_AUTH}>
            Kirim tautan pemulihan
          </Button>

          <TautanKembaliMasuk />
        </form>
      )}
    </div>
  );
}
