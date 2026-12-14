import os from "node:os";
import type { NextConfig } from "next";

/**
 * Dua target build dari satu kode:
 *
 * - **Web** (bawaan): halaman dirender di server, data sudah siap saat dibuka.
 * - **Android** (`NEXT_PUBLIC_BUILD_TARGET=native`): halaman diekspor menjadi
 *   berkas statis (`out/`) lalu dibundel ke dalam APK oleh Capacitor. Pada
 *   target ini tidak ada server, jadi data diambil langsung di perangkat.
 */
const NATIVE = process.env.NEXT_PUBLIC_BUILD_TARGET === "native";

/**
 * Alamat IPv4 mesin ini di jaringan lokal, misalnya 192.168.18.88.
 *
 * Dipakai untuk `allowedDevOrigins`. Next 16 menolak permintaan ke sumber daya
 * pengembangan (HMR dan bundel klien) yang datang dari asal yang berbeda.
 * Akibatnya, saat halaman dibuka dari ponsel lewat alamat LAN, halaman memang
 * tampil tetapi tidak hidup sama sekali: tidak ada satu pun tombol yang
 * berfungsi, karena JavaScript-nya tidak pernah dimuat. Gejalanya menyesatkan
 * karena halaman terlihat normal, hanya diam.
 *
 * Daftarnya dibaca dari antarmuka jaringan mesin, bukan ditulis tetap, supaya
 * tetap benar ketika alamat LAN berubah.
 */
function alamatLokal(): string[] {
  return Object.values(os.networkInterfaces())
    .flatMap((daftar) => daftar ?? [])
    .filter((n) => n.family === "IPv4" && !n.internal)
    .map((n) => n.address);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: alamatLokal(),
  // API Go dipanggil dari server (SSR / route handler), bukan dari browser.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(NATIVE
    ? {
        output: "export" as const,
        // Berkas statis disajikan dari sistem berkas lokal (WebView), jadi
        // setiap rute perlu berkas `index.html` sendiri.
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        // Cache rute di peramban dibatasi 30 detik, sejalan staleTime React
        // Query. Tanpa ini halaman dinamis tidak disimpan sama sekali
        // (dynamic: 0) sehingga tiap ketukan tab menunggu render server +
        // backend, sedangkan prefetch penuh (prefetch={true} di tab utama)
        // justru disimpan 5 menit (static) dan datanya bisa basi. 30 detik
        // membuat bolak-balik tab terasa seketika tanpa menyajikan data lama;
        // mutasi tetap menyegarkan lewat invalidasi React Query.
        experimental: {
          staleTimes: {
            dynamic: 30,
            static: 30,
          },
          // Impor ikon/animasi dipangkas per nama yang benar-benar dipakai,
          // bukan menyeret seluruh pustakanya ke bundel tiap halaman.
          optimizePackageImports: ["lucide-react", "framer-motion"],
          // CSS digabung per grafik rute: halaman publik tidak ikut
          // mengunduh CSS halaman dalam yang tidak pernah direndernya.
          cssChunking: "graph",
        },

        /* Header keamanan (baseline Zennn + temuan PageSpeed 14 Des):
           CSP membatasi sumber skrip/gaya/bingkai hanya ke diri sendiri dan
           Google Identity Services; COOP same-origin-allow-popups adalah
           pilihan yang kompatibel dengan popup login Google; frame-ancestors
           'none' + X-Frame-Options mencegah clickjacking. 'unsafe-inline'
           pada skrip/gaya masih diperlukan Next.js (skrip inline hidrasi)
           dan gaya inline komponen; itu dicatat jujur, bukan dilonggarkan
           lebih jauh. img/connect https: diperlukan foto Supabase dan API. */
        async headers() {
          const csp = [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' https://accounts.google.com",
            "style-src 'self' 'unsafe-inline' https://accounts.google.com",
            "img-src 'self' data: blob: https:",
            "font-src 'self' data: https://fonts.gstatic.com",
            "connect-src 'self' https:",
            "frame-src https://accounts.google.com",
            "frame-ancestors 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
            "worker-src 'self' blob:",
            "manifest-src 'self'",
          ].join("; ");
          return [
            {
              source: "/:path*",
              headers: [
                { key: "Content-Security-Policy", value: csp },
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
                {
                  key: "Cross-Origin-Opener-Policy",
                  value: "same-origin-allow-popups",
                },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "X-Content-Type-Options", value: "nosniff" },
                {
                  key: "Referrer-Policy",
                  value: "strict-origin-when-cross-origin",
                },
                {
                  key: "Permissions-Policy",
                  value: "camera=(), microphone=(), geolocation=()",
                },
              ],
            },
          ];
        },
        async rewrites() {
          return [
            {
              source: "/uploads/:path*",
              destination: "/api/uploads/:path*",
            },
          ];
        },
      }),
};

export default nextConfig;
