/**
 * Keputusan tombol kembali Android, bertahap:
 *
 * 1. Panel/dialog terbuka → tutup dulu, halaman tidak berubah.
 * 2. Bukan halaman akar → kembali ke halaman sebelumnya, atau ke dasbor
 *    bila tidak ada halaman sebelumnya (mis. aplikasi dibuka langsung
 *    di Pengaturan/Pendamping).
 * 3. Sudah di dasbor (halaman akar) → tekan sekali hanya meminta
 *    konfirmasi; tekan lagi dalam jeda singkat barulah keluar.
 *
 * Fungsi murni supaya alurnya bisa diuji tanpa perangkat: komponen
 * `TombolKembaliAndroid` yang menjalankannya, `MainActivity` yang
 * meneruskan tekanan tombol fisiknya. Di browser fungsi ini tidak
 * pernah dipanggil.
 */

export type AksiBackAndroid =
  | "tutup-dialog"
  | "kembali"
  | "ke-dasbor"
  | "minta-konfirmasi-keluar"
  | "keluar";

/** Jeda tekan-lagi-untuk-keluar di dasbor (ms). */
export const JEDA_KONFIRMASI_KELUAR_MS = 2500;

/**
 * Halaman akar: dari sini tombol kembali tidak pergi ke halaman lain.
 * Perkenalan ikut akar — kembali ke dasbor dari sana hanya akan
 * dipantulkan gerbang sesi kembali ke perkenalan.
 */
const HALAMAN_AKAR = new Set(["/dashboard", "/onboarding"]);

export function tentukanAksiBackAndroid({
  pathname,
  adaDialogTerbuka,
  adaHalamanSebelumnya,
  tekanKonfirmasiTerakhirPada,
  sekarang,
}: {
  pathname: string;
  adaDialogTerbuka: boolean;
  adaHalamanSebelumnya: boolean;
  /** Waktu (ms) tekanan pertama di dasbor; 0 bila belum pernah. */
  tekanKonfirmasiTerakhirPada: number;
  sekarang: number;
}): AksiBackAndroid {
  if (adaDialogTerbuka) return "tutup-dialog";

  const bersih = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (HALAMAN_AKAR.has(bersih)) {
    return sekarang - tekanKonfirmasiTerakhirPada <= JEDA_KONFIRMASI_KELUAR_MS &&
      tekanKonfirmasiTerakhirPada > 0
      ? "keluar"
      : "minta-konfirmasi-keluar";
  }

  return adaHalamanSebelumnya ? "kembali" : "ke-dasbor";
}
