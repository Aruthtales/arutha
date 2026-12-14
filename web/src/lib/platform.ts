// Deteksi target build. TANPA `next/headers`, agar aman dipakai di server
// maupun klien.

/**
 * `true` bila bundel ini dibangun untuk aplikasi Android (Capacitor).
 * Nilai ini ditanam saat build (`NEXT_PUBLIC_BUILD_TARGET=native`), sehingga
 * halaman dapat memilih: ambil data di server (web/SSR) atau di perangkat.
 */
export const NATIVE = process.env.NEXT_PUBLIC_BUILD_TARGET === "native";

/**
 * Alamat API Go untuk mode Android. Di web, permintaan selalu lewat proksi
 * `/api/*` milik Next sehingga alamat ini tidak dipakai.
 * Defaultnya API produksi HTTPS, supaya APK yang dibangun tanpa pengaturan
 * tambahan langsung bisa dipakai di HP asli. Untuk pengembangan lokal lawan
 * backend di mesin sendiri, timpa saat build, mis.
 * `NEXT_PUBLIC_API_URL=http://10.0.2.2:8080` untuk emulator Android.
 */
export const NATIVE_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "https://arutha-api-production.up.railway.app";

/**
 * Nilai `prefetch` untuk tautan navigasi utama.
 *
 * - **Web**: `true` (prefetch penuh) — server Next menjawab permintaan
 *   `?_rsc=` dengan payload RSC, jadi ketukan tab terasa seketika.
 * - **Android**: `null` (prefetch bawaan). Di ekspor statis tidak ada server
 *   yang menjawab `?_rsc=`; Capacitor menyajikan `index.html` folder tujuan
 *   sebagai gantinya. Payload HTML itu meracuni cache router Next: ketukan
 *   tab sesudahnya diam saja tanpa error — pengguna terjebak di halaman
 *   yang sedang dibuka (terbukti di APK 14 Des 2026: tab bawah mati semua,
 *   sedangkan tautan tanpa `prefetch={true}` seperti kotak surat normal).
 *   Prefetch bawaan meminta berkas segmen (`__next.….__PAGE__.txt`) yang
 *   memang ada di hasil ekspor, jadi navigasi tetap seketika di perangkat.
 */
export const PREFETCH_NAV: boolean | null = NATIVE ? null : true;

/**
 * Buang garis miring di akhir pathname (`/dashboard/` → `/dashboard`).
 *
 * Build Android memakai `trailingSlash: true` (setiap rute perlu
 * `index.html` sendiri), sehingga `usePathname()` di sana mengembalikan
 * `/dashboard/`, bukan `/dashboard`. Perbandingan persis seperti
 * `pathname === "/companion"` karena itu selalu gagal di Android:
 * Pendamping ikut terbungkus rangka aplikasi (bilah atas + menu bawah
 * dobel) dan lencana rentetan hari muncul lagi di Dasbor. Di web pathname
 * tidak pernah berakhiran garis miring, jadi normalisasi ini tidak
 * mengubah apa pun di sana.
 */
export function normalisasiPathname(pathname: string | null): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "");
}
