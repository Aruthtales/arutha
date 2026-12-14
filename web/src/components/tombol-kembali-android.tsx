"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { NATIVE, normalisasiPathname } from "@/lib/platform";
import {
  JEDA_KONFIRMASI_KELUAR_MS,
  tentukanAksiBackAndroid,
} from "@/lib/tombol-kembali";
import { useToast } from "./toast-store";

declare global {
  interface Window {
    /**
     * Dipanggil `MainActivity` (Android) setiap tombol kembali ditekan.
     * Mengembalikan `"keluar"` bila aplikasi boleh ditutup, `"ditangani"`
     * bila tekanan itu sudah dipakai menutup dialog / berpindah halaman /
     * meminta konfirmasi. Plugin `@capacitor/app` tidak terpasang, jadi
     * jembatan kecil inilah penggantinya — tanpa dependensi baru.
     */
    __aruthaTanganiBackAndroid?: () => "keluar" | "ditangani";
  }
}

/**
 * Tombol kembali Android bertahap (khusus aplikasi Android).
 *
 * Tanpa penangan ini, tombol kembali langsung menutup aplikasi dari
 * halaman mana pun — termasuk Pendamping — karena tidak ada plugin App
 * Capacitor yang meneruskannya ke WebView. Alurnya sekarang:
 * dialog terbuka ditutup dulu (lewat peristiwa Escape yang sama dengan
 * papan ketik), lalu kembali ke halaman sebelumnya atau dasbor, dan
 * hanya di dasbor aplikasi bisa keluar, itu pun setelah tekan sekali
 * lagi dalam beberapa detik (konfirmasinya toast di atas).
 *
 * Di browser komponen ini tidak memasang apa pun.
 */
export function TombolKembaliAndroid() {
  const pathname = normalisasiPathname(usePathname());
  const router = useRouter();
  const push = useToast((s) => s.push);

  // Tumpukan halaman yang pernah dibuka di sesi ini. Riwayat WebView
  // tidak dipakai: navigasi tab (dasbor → misi → dasbor) membuatnya
  // berputar, sedangkan tumpukan ini selalu tahu halaman sebelumnya.
  const tumpukan = useRef<string[]>([]);
  const halamanKini = useRef(pathname);
  const tekanKonfirmasiTerakhir = useRef(0);

  useEffect(() => {
    halamanKini.current = pathname;
    const t = tumpukan.current;
    if (t[t.length - 1] === pathname) return;
    // Pindah ke halaman yang persis di bawah puncak = gerakan kembali
    // (mis. menekan tab dasbor dari misi): puncak dilepas, bukan ditumpuk.
    if (t[t.length - 2] === pathname) {
      t.pop();
      return;
    }
    t.push(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!NATIVE) return;

    const tangani = (): "keluar" | "ditangani" => {
      const adaDialogTerbuka = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"]'),
      );
      const aksi = tentukanAksiBackAndroid({
        pathname: halamanKini.current,
        adaDialogTerbuka,
        adaHalamanSebelumnya: tumpukan.current.length > 1,
        tekanKonfirmasiTerakhirPada: tekanKonfirmasiTerakhir.current,
        sekarang: Date.now(),
      });

      switch (aksi) {
        case "tutup-dialog":
          // Semua panel/dialog Arutha menutup pada Escape (panel bukti
          // misi, buat misi AI, cek suasana hati, tutorial, laci menu…).
          document.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
          );
          return "ditangani";
        case "kembali": {
          tumpukan.current.pop();
          const tujuan = tumpukan.current[tumpukan.current.length - 1] ?? "/dashboard";
          router.replace(tujuan);
          return "ditangani";
        }
        case "ke-dasbor":
          tumpukan.current = ["/dashboard"];
          router.replace("/dashboard");
          return "ditangani";
        case "minta-konfirmasi-keluar":
          tekanKonfirmasiTerakhir.current = Date.now();
          push({
            kind: "info",
            title: "Tekan sekali lagi untuk keluar",
            desc: "Tekan tombol kembali sekali lagi dalam beberapa detik untuk keluar dari Arutha.",
            durasiMs: JEDA_KONFIRMASI_KELUAR_MS,
          });
          return "ditangani";
        case "keluar":
          tekanKonfirmasiTerakhir.current = 0;
          return "keluar";
      }
    };

    window.__aruthaTanganiBackAndroid = tangani;
    return () => {
      if (window.__aruthaTanganiBackAndroid === tangani) {
        delete window.__aruthaTanganiBackAndroid;
      }
    };
  }, [router, push]);

  return null;
}
