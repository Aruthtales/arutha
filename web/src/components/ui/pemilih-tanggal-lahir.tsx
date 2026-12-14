"use client";

import { CalendarDays } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Tombol pemilih tanggal lahir. Panel kalendernya sendiri dimuat malas
 * (hanya saat pertama dibuka) supaya halaman masuk/daftar tidak membawa
 * kode kalender di bundel awalnya — PageSpeed login tetap ringan.
 * Nilai tetap "YYYY-MM-DD", sama seperti `<input type="date">` lama.
 */
const PanelTanggalLahir = dynamic(() => import("./panel-tanggal-lahir"), { ssr: false });

function tampilkan(nilai: string): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nilai);
  if (!cocok) return "";
  const tanggal = new Date(Number(cocok[1]), Number(cocok[2]) - 1, Number(cocok[3]));
  return tanggal.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function PemilihTanggalLahir({
  label,
  value,
  onChange,
  error,
  hint,
  className,
  name,
}: {
  label: string;
  /** "YYYY-MM-DD" atau "" bila belum dipilih. */
  value: string;
  onChange: (nilai: string) => void;
  error?: string;
  hint?: string;
  className?: string;
  name?: string;
}) {
  const id = useId();
  const [terbuka, setTerbuka] = useState(false);
  const tombolRef = useRef<HTMLButtonElement>(null);
  const teks = tampilkan(value);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  function tutup() {
    setTerbuka(false);
    // Fokus kembali ke tombol pemicu, bukan hilang ke awal halaman.
    tombolRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-1.5">
      <span id={`${id}-label`} className="block text-sm font-medium text-mist">
        {label}
      </span>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={tombolRef}
        type="button"
        aria-labelledby={`${id}-label ${id}-nilai`}
        aria-haspopup="dialog"
        aria-expanded={terbuka}
        aria-describedby={describedBy}
        onClick={() => setTerbuka(true)}
        className={cn(
          "flex h-11 w-full items-center gap-2.5 rounded-xl border bg-void2/70 px-3.5 text-left text-sm transition",
          "focus:border-arcana focus:outline-none focus:ring-2 focus:ring-arcana/30",
          error ? "border-bahaya/60" : "border-line",
          className,
        )}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-aurum" aria-hidden />
        <span id={`${id}-nilai`} className={cn("min-w-0 truncate", teks ? "text-white" : "text-mist")}>
          {teks || "Pilih tanggal lahir"}
        </span>
      </button>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-bahaya">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-mist">
          {hint}
        </p>
      ) : null}

      {terbuka ? (
        <PanelTanggalLahir
          nilai={value}
          onTutup={tutup}
          onPilih={(nilai) => {
            onChange(nilai);
            tutup();
          }}
        />
      ) : null}
    </div>
  );
}
