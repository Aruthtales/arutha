import { VERSI_APLIKASI } from "./versi-aplikasi";

/**
 * Pembaruan aplikasi lewat GitHub Releases (repo publik Aruthtales/arutha).
 *
 * Tidak ada server pembaruan sendiri dan tidak ada plugin native tambahan:
 * daftar rilis dibaca dari API publik GitHub (tanpa token; batas 60
 * permintaan/jam per IP, jauh di atas kebutuhan tombol manual), lalu APK
 * diunduh lewat peramban sistem. Android sendiri yang menampilkan dialog
 * pemasangan dan meminta izin "pasang aplikasi dari sumber ini" — aplikasi
 * tidak bisa memasang APK diam-diam, dan itu memang batas keamanan Android.
 */

export const URL_RILIS = "https://github.com/Aruthtales/arutha/releases";
const URL_API_RILIS = "https://api.github.com/repos/Aruthtales/arutha/releases?per_page=10";

export interface RilisArutha {
  /** Tag mentah dari GitHub, mis. "v0.1.0-uji" atau "v1.2". */
  tag: string;
  /** Angka versi dari tag tanpa awalan v dan tanpa akhiran, mis. "0.1.0". */
  versi: string;
  /** true bila rilis ditandai pra-rilis di GitHub (mis. v0.1.0-uji). */
  praRilis: boolean;
  /** Halaman rilis di GitHub. */
  urlHalaman: string;
  /** Tautan unduh aset .apk, atau null bila rilis tidak membawa APK. */
  urlApk: string | null;
  /** Ukuran APK dalam byte, bila ada. */
  ukuranApk: number | null;
  /** Waktu terbit ISO, bila ada. */
  terbitPada: string | null;
}

interface AsetMentah {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

interface RilisMentah {
  tag_name?: unknown;
  prerelease?: unknown;
  draft?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  assets?: unknown;
}

/** Ambil angka versi dari tag: "v1.2-uji" → "1.2", "v0.1.0" → "0.1.0". */
export function versiDariTag(tag: string): string {
  const cocok = tag.trim().replace(/^v/i, "").match(/^\d+(?:\.\d+)*/);
  return cocok ? cocok[0] : "";
}

/**
 * Bandingkan dua versi angka ("1.1" lawan "1.10" dan sebagainya).
 * Mengembalikan -1 bila a lebih lama, 0 bila sama, 1 bila a lebih baru.
 * Bagian yang hilang dianggap 0, jadi "1.1" sama dengan "1.1.0".
 */
export function bandingVersi(a: string, b: string): -1 | 0 | 1 {
  const bagianA = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const bagianB = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const panjang = Math.max(bagianA.length, bagianB.length);
  for (let i = 0; i < panjang; i += 1) {
    const selisih = (bagianA[i] ?? 0) - (bagianB[i] ?? 0);
    if (selisih !== 0) return selisih > 0 ? 1 : -1;
  }
  return 0;
}

/** true bila rilis ini lebih baru dari versi yang terpasang. */
export function adaPembaruan(rilis: RilisArutha, versiTerpasang = VERSI_APLIKASI): boolean {
  return rilis.versi !== "" && bandingVersi(rilis.versi, versiTerpasang) > 0;
}

function petakanRilis(mentah: RilisMentah): RilisArutha | null {
  if (typeof mentah.tag_name !== "string" || mentah.draft === true) return null;
  const aset = Array.isArray(mentah.assets) ? (mentah.assets as AsetMentah[]) : [];
  // Aset APK sungguhan, bukan berkas checksum ".apk.sha256".
  const apk = aset.find(
    (a) =>
      typeof a.name === "string" &&
      a.name.toLowerCase().endsWith(".apk") &&
      typeof a.browser_download_url === "string",
  );
  return {
    tag: mentah.tag_name,
    versi: versiDariTag(mentah.tag_name),
    praRilis: mentah.prerelease === true,
    urlHalaman: typeof mentah.html_url === "string" ? mentah.html_url : URL_RILIS,
    urlApk: apk && typeof apk.browser_download_url === "string" ? apk.browser_download_url : null,
    ukuranApk: apk && typeof apk.size === "number" ? apk.size : null,
    terbitPada: typeof mentah.published_at === "string" ? mentah.published_at : null,
  };
}

/**
 * Rilis terbaru, TERMASUK pra-rilis.
 *
 * Sengaja memakai daftar `/releases`, bukan `/releases/latest`: endpoint
 * "latest" GitHub melewatkan pra-rilis, padahal rilis uji Arutha
 * (v0.1.0-uji) memang pra-rilis dan harus tetap terlihat. Daftar itu sudah
 * terurut dari yang paling baru terbit, jadi entri pertama yang bukan draf
 * adalah yang terbaru.
 */
export async function ambilRilisTerbaru(): Promise<RilisArutha> {
  let respons: Response;
  try {
    respons = await fetch(URL_API_RILIS, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
    });
  } catch {
    throw new Error("Tidak bisa menghubungi GitHub. Periksa koneksimu lalu coba lagi.");
  }
  if (respons.status === 403 || respons.status === 429) {
    throw new Error("GitHub sedang membatasi permintaan. Tunggu sebentar lalu coba lagi.");
  }
  if (!respons.ok) {
    throw new Error("Daftar rilis Arutha tidak bisa dibaca saat ini. Coba lagi sebentar lagi.");
  }
  const data: unknown = await respons.json().catch(() => null);
  const daftar = Array.isArray(data) ? (data as RilisMentah[]) : [];
  for (const mentah of daftar) {
    const rilis = petakanRilis(mentah);
    if (rilis) return rilis;
  }
  throw new Error("Belum ada rilis Arutha yang diterbitkan.");
}

/** "10,7 MB" dari jumlah byte, untuk keterangan ukuran unduhan. */
export function formatUkuran(byte: number): string {
  if (byte < 1024 * 1024) return `${Math.max(1, Math.round(byte / 1024))} KB`;
  return `${(byte / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
