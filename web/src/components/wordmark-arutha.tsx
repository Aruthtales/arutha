import { cn } from "@/lib/utils";

/**
 * Wordmark Arutha: huruf A sederhana rancangan baru (izin Zennn) diikuti
 * teks RUTHA, terbaca utuh ARUTHA. A-nya dua goresan tegak dengan bintang
 * kecil emas redup sebagai palang dan aura lima kelopak bunga samar di
 * puncaknya, gema emblem awal — nuansa tarot/bintang tanpa ornamen ramai,
 * tetap jelas dari hero landing besar sampai navbar dashboard kecil.
 *
 * Satu komponen untuk landing, dashboard, auth, dan footer supaya
 * identitasnya tidak berbeda-beda antarhalaman. Ukuran diatur lewat
 * `className` (kelas teks, mis. "text-[17px]"); A mengikuti ukuran teks.
 *
 * Penyelarasan A dengan RUTHA memakai garis dasar (baseline), bukan tepi
 * bawah kotak teks: wadahnya `items-baseline`, dan karena SVG tidak punya
 * garis dasar sendiri, tepi bawah SVG-lah yang mendarat tepat di baseline
 * RUTHA di semua ukuran dan font. Tinggi SVG 0,78em membuat goresan A
 * setinggi huruf kapital (±0,70em; sisa ruangnya untuk aura bunga di
 * puncak dan ujung goresan). Cara lama (`items-end` + geser -0,05em)
 * membuat A tenggelam di bawah baseline dan puncaknya di bawah RUTHA,
 * seperti terlihat di navbar aplikasi pada tangkapan layar uji manual.
 */

/** Huruf A sederhana: dua goresan, bintang emas kecil sebagai palang. */
export function HurufA({ className }: { className?: string }) {
  return (
    <svg viewBox="0 -0.6 26 29.8" className={className} aria-hidden="true" focusable="false">
      {/* Aura bunga: lima kelopak sangat samar mekar di puncak A, gema
          emblem Arutha awal. Di ukuran navbar ia tinggal pendaran emas
          halus; di hero kelopaknya terasa. */}
      <g fill="var(--color-aurum, #c6a463)" opacity="0.38">
        <ellipse cx="13" cy="2.2" rx="1.7" ry="2.6" />
        <ellipse cx="9.6" cy="3.6" rx="1.5" ry="2.3" transform="rotate(-38 9.6 3.6)" />
        <ellipse cx="16.4" cy="3.6" rx="1.5" ry="2.3" transform="rotate(38 16.4 3.6)" />
        <ellipse cx="7.4" cy="6.6" rx="1.3" ry="2" transform="rotate(-72 7.4 6.6)" />
        <ellipse cx="18.6" cy="6.6" rx="1.3" ry="2" transform="rotate(72 18.6 6.6)" />
      </g>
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
        "inline-flex items-baseline gap-[.03em] leading-none font-semibold tracking-[.07em] text-gading",
        className,
      )}
      role="img"
      aria-label="Arutha"
    >
      <HurufA className="block h-[.78em] w-auto drop-shadow-[0_0_4px_rgba(198,164,99,.35)]" />
      <span aria-hidden="true">RUTHA</span>
    </span>
  );
}
