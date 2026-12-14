"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Tombol "Lanjutkan dengan Google".
 *
 * Tombolnya sendiri digambar Arutha dan tampil seketika dari HTML server,
 * sedangkan skrip Google Identity Services (167 KiB) baru dimuat saat
 * pengguna menunjukkan niat memakainya (pointer masuk, fokus, atau sentuh).
 * Sebelumnya skrip itu dimuat saat browser idle dan teks tombol resmi Google
 * menjadi elemen LCP halaman login (3,6 dtk di PageSpeed mobile), padahal
 * sebagian besar pengunjung masuk dengan email.
 *
 * Saat tombol ditekan, alur resminya tetap Google Identity Services:
 * `prompt()` menampilkan pemilih akun Google yang asli dan aplikasi hanya
 * menerima **ID token** — bukan kata sandi. Token itu diverifikasi ulang
 * oleh server Go sebelum sesi Arutha diterbitkan. Bila prompt tidak tampil
 * (ditolak/dilewati peramban atau ditutup pengguna), tombol resmi Google
 * digambar menggantikan tombol ini sebagai jalan kembali, jadi tidak ada
 * pengguna yang terkunci di luar.
 *
 * Catatan Android: Google menolak alur masuk di dalam WebView, jadi tombol
 * web ini tidak tampil di aplikasi native; di sana dipakai plugin sosial
 * login native dari auth-form.
 */

interface NotifikasiPrompt {
  isNotDisplayed: () => boolean;
  isSkippedMoment: () => boolean;
  isDismissedMoment: () => boolean;
  getNotDisplayedReason?: () => string;
  getSkippedReason?: () => string;
  getDismissedReason?: () => string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (respon: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          prompt: (listener?: (notifikasi: NotifikasiPrompt) => void) => void;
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
 * lagi tiap pindah mode daftar/masuk membuat Google mencatat peringatan di
 * konsol. Callback yang dipakai selalu yang terbaru lewat
 * `callbackTerbaru`, jadi inisialisasi sekali tidak mengunci callback lama.
 */
let sudahInisialisasi = false;
let callbackTerbaru: ((credential: string) => void) | null = null;

function inisialisasiSekali() {
  if (sudahInisialisasi || !window.google?.accounts?.id) return;
  sudahInisialisasi = true;
  window.google.accounts.id.initialize({
    client_id: CLIENT_ID,
    // Jangan memilih akun sendiri tanpa ketukan pengguna: tombol ini
    // ditekan dengan sadar, pemilih akunnya harus tetap terlihat.
    auto_select: false,
    cancel_on_tap_outside: true,
    callback: (respon) => {
      if (respon.credential) callbackTerbaru?.(respon.credential);
    },
  });
}

/** Muat skrip Google sekali saja, lalu pakai ulang untuk kebutuhan berikutnya. */
function muatSkripGoogle(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("bukan browser"));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (janjiSkrip) return janjiSkrip;

  // Pemanasan koneksi hanya saat niat pengguna terlihat, bukan saat halaman
  // dibuka — preconnect dini ikut berebut jaringan dengan render pertama.
  if (!document.querySelector('link[rel="preconnect"][href="https://accounts.google.com"]')) {
    const preconnect = document.createElement("link");
    preconnect.rel = "preconnect";
    preconnect.href = "https://accounts.google.com";
    document.head.appendChild(preconnect);
  }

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
    janjiSkrip = null; // biarkan dicoba lagi pada ketukan berikutnya
    throw error;
  });

  return janjiSkrip;
}

/** Logo G resmi Google, empat warna mereknya, digambar sebagai SVG sebaris. */
function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#FFC107"
        d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
      />
    </svg>
  );
}

type Keadaan = "awal" | "memuat" | "resmi" | "gagal";

const TEKS_TOMBOL = {
  continue_with: "Lanjutkan dengan Google",
  signin_with: "Masuk dengan Google",
  signup_with: "Lanjutkan dengan Google",
} as const;

export function GoogleButton({
  onCredential,
  teks = "continue_with",
}: {
  onCredential: (credential: string) => void;
  teks?: keyof typeof TEKS_TOMBOL;
}) {
  const wadahResmi = useRef<HTMLDivElement>(null);
  const [keadaan, setKeadaanState] = useState<Keadaan>("awal");
  const keadaanRef = useRef<Keadaan>("awal");
  const setKeadaan = useCallback((baru: Keadaan) => {
    keadaanRef.current = baru;
    setKeadaanState(baru);
  }, []);

  // Callback terbaru selalu dipakai inisialisasi sekali di atas.
  useEffect(() => {
    callbackTerbaru = onCredential;
  }, [onCredential]);

  /* Gambar tombol resmi Google sebagai jalan kembali bila prompt tidak
     tampil. Lebarnya dihitung dari wadah (Google menolak di bawah 200 px)
     dan digambar ulang setelah ukuran berhenti berubah, supaya kartu auth
     tidak dipaksa melebar saat jendela dikecilkan. */
  const gambarTombolResmi = useCallback(() => {
    const el = wadahResmi.current;
    if (!el || !window.google?.accounts?.id) return;
    const lebar = Math.max(200, Math.min(400, Math.round(el.clientWidth || 320)));
    el.innerHTML = "";
    window.google.accounts.id.renderButton(el, {
      type: "standard",
      theme: "filled_black",
      size: "large",
      shape: "rectangular",
      text: teks,
      logo_alignment: "center",
      width: lebar,
    });
  }, [teks]);

  useEffect(() => {
    if (keadaan !== "resmi") return;
    gambarTombolResmi();
    let timer = 0;
    const pengamat = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(gambarTombolResmi, 140);
    });
    if (wadahResmi.current) pengamat.observe(wadahResmi.current);
    return () => {
      window.clearTimeout(timer);
      pengamat.disconnect();
    };
  }, [keadaan, gambarTombolResmi]);

  /* Niat pengguna terlihat: panaskan skrip Google di latar supaya ketukan
     berikutnya terasa seketika. Tidak ada prompt yang dibuka di sini. */
  const panaskan = useCallback(() => {
    if (NATIVE || !CLIENT_ID || keadaanRef.current !== "awal") return;
    muatSkripGoogle()
      .then(inisialisasiSekali)
      .catch(() => {
        /* kegagalan pemanasan tidak ditampilkan; ketukan akan mencoba lagi */
      });
  }, []);

  const tekan = useCallback(async () => {
    if (keadaanRef.current === "memuat") return;
    setKeadaan("memuat");
    try {
      await muatSkripGoogle();
      if (!window.google?.accounts?.id) throw new Error("Google Identity Services tidak tersedia");
      inisialisasiSekali();
      window.google.accounts.id.prompt((notifikasi) => {
        if (
          notifikasi.isNotDisplayed() ||
          notifikasi.isSkippedMoment() ||
          notifikasi.isDismissedMoment()
        ) {
          // Prompt tidak tampil atau ditutup: sediakan tombol resmi Google
          // di tempat yang sama, pengguna tinggal menekannya sekali lagi.
          setKeadaan("resmi");
        }
      });
      // Prompt sedang tampil; kembalikan tombol ke keadaan awal di belakang
      // pemilih akun. Bila pengguna memilih akun, callback yang bekerja.
      window.setTimeout(() => {
        if (keadaanRef.current === "memuat") setKeadaan("awal");
      }, 600);
    } catch {
      setKeadaan("gagal");
    }
  }, [setKeadaan]);

  // Di Android, atau bila Client ID belum diatur, tidak ada yang ditampilkan.
  if (NATIVE || !CLIENT_ID) return null;

  /* Tinggi wadah TETAP 44px sejak render pertama: tombol custom, keadaan
     memuat, dan tombol resmi semuanya menempati ruang yang sama, jadi
     tidak ada pergeseran layout (CLS) di keadaan mana pun. */
  return (
    <div className="relative h-11 w-full">
      {keadaan === "resmi" ? (
        <div
          ref={wadahResmi}
          className="flex h-11 w-full min-w-0 items-center justify-center overflow-hidden"
          aria-label={TEKS_TOMBOL[teks]}
        />
      ) : (
        <button
          type="button"
          onClick={tekan}
          onPointerEnter={panaskan}
          onFocus={panaskan}
          onTouchStart={panaskan}
          disabled={keadaan === "memuat"}
          aria-busy={keadaan === "memuat"}
          className="flex h-11 w-full items-center justify-center gap-3 rounded-[13px] border border-line bg-surface2 px-4 text-sm font-medium text-gading transition hover:border-arcana/50 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-arcana-lembut active:bg-void2 disabled:cursor-wait disabled:opacity-80"
        >
          {keadaan === "memuat" ? (
            <>
              <span
                aria-hidden
                className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-gading/25 border-t-gading"
              />
              Menghubungkan ke Google…
            </>
          ) : (
            <>
              <LogoGoogle />
              {TEKS_TOMBOL[teks]}
            </>
          )}
        </button>
      )}
      {keadaan === "gagal" ? (
        <p
          role="alert"
          className="absolute inset-x-0 top-full mt-1 text-center text-xs text-bahaya"
        >
          Google gagal dimuat. Periksa koneksi, lalu tekan tombolnya lagi.
        </p>
      ) : null}
    </div>
  );
}
