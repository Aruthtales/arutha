import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Konfigurasi aplikasi Android Arutha.
 *
 * `webDir` menunjuk ke hasil ekspor statis Next (`out/`) yang dibuat oleh
 * `pnpm android:build`. Aplikasi memanggil API Go langsung dari perangkat
 * (lihat `src/lib/platform.ts`), jadi tidak memerlukan server di dalam APK.
 */
const config: CapacitorConfig = {
  appId: "id.arutha.app",
  appName: "Arutha",
  webDir: "out",
  // Latar WebView indigo Arutha yang sama persis dengan splash native
  // (bidang polos, tanpa ikon) dan overlay layar pembuka aplikasi:
  // ketiganya satu bidang #14122a, jadi pengguna hanya melihat SATU layar
  // pembuka tanpa kedipan warna di antaranya.
  backgroundColor: "#14122a",
  android: {
    // API produksi sudah HTTPS, jadi mixed content tidak diperlukan dan
    // dimatikan: WebView https tidak boleh memuat sumber http. Bila suatu
    // saat mengembangkan lawan backend lokal http://10.0.2.2:8080 di
    // emulator, nyalakan sementara di mesin sendiri — jangan di-commit.
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
  plugins: {
    // Hanya Google yang dibundel. Facebook/Apple/Twitter punya SDK sendiri dan
    // tidak dipakai Arutha — membiarkannya menyala menambah ukuran APK.
    SocialLogin: {
      providers: { google: true, apple: false, facebook: false, twitter: false },
      logLevel: 1,
    },
  },
};

export default config;
