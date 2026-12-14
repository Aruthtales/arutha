"use client";

import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Potongan tampilan bersama halaman auth (masuk, daftar, lupa & atur ulang
 * kata sandi). Satu tempat untuk kelas kartu/input/tombol dan kepala
 * formulir, supaya keempat halaman selalu sekeluarga dengan landing dan
 * tidak ada gaya yang menyimpang sendiri-sendiri.
 */

export const KELAS_KARTU_AUTH = "kaca-auth w-full overflow-hidden p-4 min-[360px]:p-5 sm:p-6";

export const KELAS_INPUT_AUTH =
  "h-11 rounded-[13px] bg-white/[.04] text-base text-[#ede9de] placeholder:text-[#7e8099] focus:border-[#8d7fc4] focus:ring-[#6a5bb5]/35 sm:text-sm";

export const KELAS_TOMBOL_UTAMA_AUTH =
  "min-h-11 w-full rounded-[13px] bg-[#6a5bb5] text-[15px] font-bold text-[#f2efff] shadow-[0_12px_28px_rgba(70,56,150,.35),inset_0_1px_0_rgba(255,255,255,.18)] hover:bg-[#7566c2]";

export const KELAS_TOMBOL_GARIS_AUTH =
  "min-h-11 w-full rounded-[13px] border-white/[.16] bg-white/[.05] text-[#ede9de] hover:border-white/25 hover:bg-white/[.09]";

/** Kepala formulir: ikon opsional, eyebrow emas, judul serif, keterangan. */
export function KepalaAuth({
  ikon,
  ikonBahaya = false,
  eyebrow,
  judul,
  keterangan,
}: {
  ikon?: ReactNode;
  ikonBahaya?: boolean;
  eyebrow: string;
  judul: string;
  keterangan?: string;
}) {
  return (
    <div>
      {ikon ? (
        <div
          className={
            ikonBahaya
              ? "mb-3 grid h-11 w-11 place-items-center rounded-2xl border border-bahaya/35 bg-bahaya/10 text-bahaya"
              : "mb-3 grid h-11 w-11 place-items-center rounded-2xl border border-[rgba(198,164,99,.35)] bg-white/[.045] text-[#c6a463]"
          }
        >
          {ikon}
        </div>
      ) : null}
      <p className="text-[11px] font-bold tracking-[.22em] text-[#c6a463] uppercase">{eyebrow}</p>
      <h1 className="font-cormorant mt-1.5 text-[26px] leading-[1.1] font-semibold text-[#ede9de] sm:text-[30px]">
        {judul}
      </h1>
      {keterangan ? (
        <p className="mt-2 text-sm leading-relaxed text-[#a9abc0]">{keterangan}</p>
      ) : null}
    </div>
  );
}

/** Kotak galat formulir, diumumkan pembaca layar lewat role="alert". */
export function KotakGalatAuth({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-[13px] border border-bahaya/40 bg-bahaya/10 px-3.5 py-2.5 text-sm leading-relaxed text-[#eec3c9]"
    >
      {children}
    </p>
  );
}

/** Kotak berhasil (tautan pemulihan terkirim, kata sandi diperbarui). */
export function KotakSuksesAuth({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="rounded-[13px] border border-ilmu/30 bg-ilmu/10 p-4 text-sm text-[#cfe3dc]">
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ilmu" aria-hidden />
        <div>
          <p className="font-semibold text-[#ede9de]">{judul}</p>
          <p className="mt-1 leading-relaxed text-[#cfe3dc]/90">{children}</p>
        </div>
      </div>
    </div>
  );
}

/** Tautan kembali ke halaman masuk di kaki formulir pemulihan. */
export function TautanKembaliMasuk({ teks = "Kembali ke halaman masuk" }: { teks?: string }) {
  return (
    <div className="text-center">
      <Link
        href="/login"
        className="inline-flex min-h-11 items-center gap-1.5 px-1 text-xs text-[#a9abc0] transition hover:text-[#ede9de]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        {teks}
      </Link>
    </div>
  );
}
