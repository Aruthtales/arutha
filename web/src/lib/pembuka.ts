import { NATIVE } from "./platform";

/**
 * Sinyal "halaman pertama sudah siap" untuk layar pembuka Android.
 *
 * Layar pembuka hanya ada SATU: splash native adalah bidang indigo polos,
 * overlay aplikasi (`pembuka-arutha.tsx`) muncul di atas bidang yang sama,
 * dan overlay itu bertahan sampai halaman tujuan benar-benar siap —
 * bukan sekadar sampai `window.load`. Yang memberi tanda siap:
 *
 * - `NativeGate` begitu data pengguna tiba (dasbor/halaman dalam), dan
 * - halaman masuk begitu ia terpasang (alur tanpa sesi dari gerbang awal).
 *
 * Pengendali overlay (`layar-pembuka-native.tsx`) mendengarkan sinyal ini.
 * Bendera di `window` ikut disimpan supaya sinyal yang terlanjur terkirim
 * sebelum pengendali sempat mendengarkan tidak hilang.
 */

const PERISTIWA_SIAP = "arutha:pembuka-siap";

interface JendelaPembuka {
  __aruthaPembukaSiap?: boolean;
}

export function tandaiPembukaSiap(): void {
  if (!NATIVE || typeof window === "undefined") return;
  (window as JendelaPembuka).__aruthaPembukaSiap = true;
  window.dispatchEvent(new Event(PERISTIWA_SIAP));
}

export function pembukaSudahSiap(): boolean {
  return typeof window !== "undefined" && (window as JendelaPembuka).__aruthaPembukaSiap === true;
}

export function dengarkanPembukaSiap(penangan: () => void): () => void {
  window.addEventListener(PERISTIWA_SIAP, penangan);
  return () => window.removeEventListener(PERISTIWA_SIAP, penangan);
}
