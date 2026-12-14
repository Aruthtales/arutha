import { cn } from "@/lib/utils";

/**
 * Wordmark Arutha: huruf A sederhana rancangan baru (izin Zennn) diikuti
 * teks RUTHA, terbaca utuh ARUTHA. A-nya dua goresan tegak dengan bintang
 * kecil emas redup sebagai palang — nuansa tarot/bintang tanpa ornamen,
 * tetap jelas dari hero landing besar sampai navbar dashboard kecil.
 *
 * Satu komponen untuk landing, dashboard, auth, dan footer supaya
 * identitasnya tidak berbeda-beda antarhalaman. Ukuran diatur lewat
 * `className` (kelas teks, mis. "text-[17px]"); A mengikuti ukuran teks.
 */

/** Huruf A sederhana: dua goresan, bintang emas kecil sebagai palang. */
export function HurufA({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 30" className={className} aria-hidden="true" focusable="false">
      <path
        d="M13 2.5 L24 27.5 M13 2.5 L2 27.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M13 15.5 L15.6 19 L13 22.5 L10.4 19 Z" fill="var(--color-aurum, #c6a463)" />
    </svg>
  );
}

export function WordmarkArutha({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-end gap-[.04em] leading-[.92] font-semibold tracking-[.07em] text-gading",
        className,
      )}
      aria-label="Arutha"
    >
      <HurufA className="block h-[.94em] w-auto drop-shadow-[0_0_5px_rgba(198,164,99,.45)]" />
      <span aria-hidden="true" className="bg-[linear-gradient(100deg,var(--color-gading)_30%,#f7ead0_48%,var(--color-aurum)_55%,var(--color-gading)_72%)] bg-clip-text text-transparent">RUTHA</span>
    </span>
  );
}
