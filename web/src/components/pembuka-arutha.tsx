import { LogoArutha } from "./logo-arutha";
import { WordmarkArutha } from "./wordmark-arutha";

/**
 * Tampilan layar pembuka aplikasi Android (placeholder server).
 *
 * Dirender hanya pada build native dari `app/layout.tsx`, jadi ia sudah
 * menutupi layar sejak cat pertama di dalam APK — menyambung mulus dari
 * splash native indigo ke halaman pertama. Pelepasannya dikerjakan
 * `LayarPembukaNative`. Di web komponen ini tidak pernah dirender.
 *
 * Ukuran logo/wordmark memakai `clamp` berbasis lebar layar supaya rapi
 * dari HP kecil sampai besar; animasi hanya opacity/transform dan mati
 * pada `prefers-reduced-motion` lewat kelas `anim-*` global.
 */
export function PembukaArutha() {
  return (
    <div
      id="pembuka-arutha"
      role="status"
      aria-label="Memuat Arutha"
      className="fixed inset-0 z-[100] grid place-items-center px-6 transition-opacity duration-[380ms] ease-out"
      style={{
        background:
          "radial-gradient(720px 460px at 50% 32%, rgba(106,91,181,.22), transparent 62%), radial-gradient(560px 380px at 50% 88%, rgba(198,164,99,.08), transparent 60%), linear-gradient(180deg, #171433, #14122a 45%, #100e22)",
      }}
    >
      <div className="anim-rise flex flex-col items-center text-center">
        <span className="relative grid place-items-center">
          <span
            aria-hidden
            className="absolute h-[clamp(7.5rem,34vw,10rem)] w-[clamp(7.5rem,34vw,10rem)] rounded-full border border-aurum/25"
          />
          <span
            aria-hidden
            className="absolute h-[clamp(9rem,42vw,12rem)] w-[clamp(9rem,42vw,12rem)] rounded-full border border-line"
          />
          <LogoArutha className="relative h-[clamp(5.5rem,26vw,7.5rem)]" alt="" prioritas />
        </span>
        <WordmarkArutha className="mt-7 text-[clamp(19px,5.6vw,24px)]" />
        <p className="mt-2 text-xs tracking-wide text-mist">Menyiapkan perjalananmu…</p>
        <span
          aria-hidden
          className="mt-6 block h-[3px] w-28 overflow-hidden rounded-full bg-surface2"
        >
          <span className="anim-bilah-pembuka block h-full w-1/2 rounded-full bg-aurum/80" />
        </span>
      </div>
    </div>
  );
}
