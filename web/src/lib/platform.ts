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
