import type { Dimension } from "@/lib/types";

/**
 * Warna lima dimensi untuk gaya sebaris (bilah, titik, garis grafik).
 *
 * Nilainya menunjuk token tema di `globals.css`, bukan hex salinan —
 * sebelumnya peta ini numpang di komponen radar dan HARTA sempat tertinggal
 * di warna lama sementara tokennya sudah pindah, jadi satu dimensi tampil
 * dua warna di halaman yang sama. Satu sumber kebenaran: token.
 */
export const WARNA_DIMENSI: Record<Dimension, string> = {
  jiwa: "var(--color-jiwa)",
  raga: "var(--color-raga)",
  harta: "var(--color-harta)",
  ilmu: "var(--color-ilmu)",
  karma: "var(--color-karma)",
};
