import { LogoArutha } from "./logo-arutha";
import { WordmarkArutha } from "./wordmark-arutha";

/**
 * SATU layar pembuka aplikasi Android.
 *
 * Splash native Android sengaja hanya bidang indigo polos #14122a
 * (lihat `android/.../res/values/styles.xml` + `drawable/splash_polos.xml`:
 * ikon splash-nya sewarna latar, bukan ikon peluncur). Overlay ini memakai
 * bidang indigo yang sama persis dan isinya muncul memudar-naik di atasnya,
 * jadi yang terlihat pengguna adalah satu layar pembuka yang terbentuk —
 * bukan splash berikon yang berganti ke layar pembuka kedua. Overlay
 * bertahan sampai halaman pertama siap (sinyal di `lib/pembuka.ts`), lalu
 * memudar sekali membuka halaman itu. Di web komponen ini tidak pernah
 * dirender.
 *
 * Ukuran logo/wordmark memakai `clamp` berbasis lebar layar supaya rapi
 * dari HP kecil sampai besar; animasi hanya opacity/transform dan mati
 * pada `prefers-reduced-motion` lewat kelas `anim-*` global.
 */

/** Isi layar pembuka, dipakai overlay awal maupun layar tunggu gerbang
 *  sesi (`native-gate.tsx`) supaya keduanya tampilan yang sama persis. */
export function IsiPembukaArutha() {
  return (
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
  );
}

/**
 * Overlay layar pembuka (placeholder server di `app/layout.tsx`, hanya
 * build native) sehingga sudah menutupi layar sejak cat pertama di dalam
 * APK, menyambung bidang indigo splash native tanpa kedipan. Pelepasannya
 * dikerjakan `LayarPembukaNative` saat halaman pertama siap.
 */
export function PembukaArutha() {
  return (
    <div
      id="pembuka-arutha"
      role="status"
      aria-label="Memuat Arutha"
      className="fixed inset-0 z-[100] grid place-items-center px-6 transition-opacity duration-[380ms] ease-out"
      // Polos #14122a, sama persis dengan splash native dan latar WebView:
      // gradasi di sini akan terlihat sebagai layar kedua yang mengganti
      // splash. Cahaya lembutnya datang dari cincin/logo yang memudar masuk.
      style={{ backgroundColor: "#14122a" }}
    >
      <IsiPembukaArutha />
    </div>
  );
}
