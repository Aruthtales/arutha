"use client";

import { useEffect, useRef, useState } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Tombol "Lanjutkan dengan Google".
 *
 * Memakai Google Identity Services resmi (bukan popup buatan sendiri), sehingga
 * pengguna melihat layar persetujuan Google yang asli dan aplikasi hanya
 * menerima **ID token** — bukan kata sandi. Token itu lalu diverifikasi ulang
 * oleh server Go sebelum sesi Arutha diterbitkan.
 *
 * Catatan Android: Google menolak alur masuk di dalam WebView, jadi tombol ini
 * hanya tampil di web. Di Android pengguna masuk dengan email & kata sandi.
 */

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (respon: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, opsi: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
const SUMBER_SKRIP = "https://accounts.google.com/gsi/client";

let janjiSkrip: Promise<void> | null = null;

/**
 * Penjaga inisialisasi Google Identity Services tingkat modul.
 *
 * `initialize()` hanya boleh dipanggil SEKALI per sesi halaman: memanggilnya
 * lagi tiap pindah mode daftar/masuk (teks tombol berubah) membuat Google
 * mencatat peringatan di konsol dan berisiko mengacaukan tombol. Pindah mode
 * cukup menggambar ulang tombolnya dengan teks baru lewat `renderButton`.
 * Callback yang dipakai selalu yang terbaru lewat `callbackTerbaru`, jadi
 * inisialisasi sekali tidak mengunci callback lama.
 */
let sudahInisialisasi = false;
let callbackTerbaru: ((credential: string) => void) | null = null;

function inisialisasiSekali() {
  if (sudahInisialisasi || !window.google?.accounts?.id) return;
  sudahInisialisasi = true;
  window.google.accounts.id.initialize({
    client_id: CLIENT_ID,
    callback: (respon) => {
      if (respon.credential) callbackTerbaru?.(respon.credential);
    },
  });
}

/** Muat skrip Google sekali saja, lalu pakai ulang untuk tombol berikutnya. */
function muatSkripGoogle(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("bukan browser"));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (janjiSkrip) return janjiSkrip;

  janjiSkrip = new Promise<void>((selesai, gagal) => {
    const adaSudah = document.querySelector<HTMLScriptElement>(`script[src="${SUMBER_SKRIP}"]`);
    const skrip = adaSudah ?? document.createElement("script");

    skrip.addEventListener("load", () => selesai(), { once: true });
    skrip.addEventListener("error", () => gagal(new Error("gagal memuat skrip Google")), {
      once: true,
    });

    if (!adaSudah) {
      skrip.src = SUMBER_SKRIP;
      skrip.async = true;
      skrip.defer = true;
      document.head.appendChild(skrip);
    }
  }).catch((error) => {
    janjiSkrip = null; // biarkan dicoba lagi pada pemuatan berikutnya
    throw error;
  });

  return janjiSkrip;
}

type Keadaan = "memuat" | "siap" | "gagal";

export function GoogleButton({
  onCredential,
  teks = "continue_with",
}: {
  onCredential: (credential: string) => void;
  teks?: "continue_with" | "signin_with" | "signup_with";
}) {
  const wadah = useRef<HTMLDivElement>(null);
  const [keadaan, setKeadaan] = useState<Keadaan>("memuat");

  // Callback terbaru selalu dipakai inisialisasi sekali di atas, tanpa
  // memicu pemuatan ulang tombol.
  useEffect(() => {
    callbackTerbaru = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (NATIVE || !CLIENT_ID) return;

    let dibatalkan = false;
    const el = wadah.current;
    if (!el) return;

    // Lebar tombol Google harus disebut saat digambar, dan Google menolaknya di
    // bawah 200 px. Karena itu lebarnya dihitung dari lebar wadah yang tersedia
    // (dibatasi 200–400 px) dan digambar ulang setiap kali wadahnya berubah —
    // tanpa itu, tombol yang digambar selebar layar lebar akan memaksa kartu
    // tetap lebar setelah jendela dikecilkan, dan halaman jadi bisa digeser
    // mendatar di ponsel.
    let lebarTerakhir = 0;

    function gambarTombol() {
      if (dibatalkan || !el || !window.google?.accounts?.id) return;
      const lebar = Math.max(200, Math.min(400, Math.round(el.clientWidth || 320)));
      if (lebar === lebarTerakhir) return;
      lebarTerakhir = lebar;
      window.google.accounts.id.renderButton(el, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        // Persegi membulat, bukan pil: seluruh antarmuka Arutha memakai sudut
        // membulat, dan tombol pil akan jadi satu-satunya bentuk bulat di sini.
        shape: "rectangular",
        text: teks,
        logo_alignment: "center",
        width: lebar,
      });
    }

    /* Skrip Google (167 KiB) ditunda sampai peramban idle supaya tidak
       berebut thread utama dengan render pertama kartu login; ruang tombol
       sudah dicadangkan tetap di bawah, jadi tidak ada pergeseran layout
       saat tombolnya tiba. Batas 1,2 detik supaya tidak terasa lambat. */
    const mulaiMuat = () => {
      if (dibatalkan) return;
      muatSkripGoogle()
      .then(() => {
        if (dibatalkan || !window.google?.accounts?.id) return;

        inisialisasiSekali();

        el.innerHTML = ""; // hindari tombol ganda saat React memasang ulang efek
        lebarTerakhir = 0;
        gambarTombol();
        setKeadaan("siap");
      })
      .catch(() => {
        if (!dibatalkan) setKeadaan("gagal");
      });
    };
    let idleId = 0;
    let timerIdle: ReturnType<typeof setTimeout> | undefined;
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(mulaiMuat, { timeout: 1200 });
    } else {
      timerIdle = globalThis.setTimeout(mulaiMuat, 350);
    }

    /* Saat jendela ditarik-tarik, tombol cukup digambar ulang sekali setelah
       ukurannya berhenti berubah — menggambar ulang tiap piksel membuat
       tombol berkedip dan terasa patah-patah. */
    let timerResize = 0;
    const pengamat = new ResizeObserver(() => {
      window.clearTimeout(timerResize);
      timerResize = window.setTimeout(gambarTombol, 140);
    });
    pengamat.observe(el);

    return () => {
      dibatalkan = true;
      if (idleId) window.cancelIdleCallback(idleId);
      clearTimeout(timerIdle);
      window.clearTimeout(timerResize);
      pengamat.disconnect();
    };
  }, [teks]);

  // Di Android, atau bila Client ID belum diatur, tidak ada yang ditampilkan.
  if (NATIVE || !CLIENT_ID) return null;

  /* Tinggi wadah TETAP 44px sejak render pertama dan teks status melayang
     di atasnya: sebelumnya teks "Menyiapkan tombol Google…" hilang saat
     tombol siap dan menggeser seluruh kartu login (CLS 0,104 di PageSpeed). */
  return (
    <div className="relative h-11 w-full">
      <link rel="preconnect" href="https://accounts.google.com" />
      <div
        ref={wadah}
        className="flex h-11 w-full min-w-0 items-center justify-center overflow-hidden"
        aria-label="Lanjutkan dengan Google"
      />
      {keadaan === "memuat" ? (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-mist" aria-hidden>
          Menyiapkan tombol Google…
        </p>
      ) : null}
      {keadaan === "gagal" ? (
        <p className="absolute inset-0 flex items-center justify-center text-center text-xs text-bahaya">
          Tombol Google gagal dimuat. Periksa koneksi, lalu muat ulang.
        </p>
      ) : null}
    </div>
  );
}
