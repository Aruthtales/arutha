"use client";

import { useEffect } from "react";
import { dengarkanPembukaSiap, pembukaSudahSiap, tandaiPembukaSiap } from "@/lib/pembuka";
import { NATIVE, normalisasiPathname } from "@/lib/platform";

/**
 * Pengendali SATU layar pembuka aplikasi Android.
 *
 * Tampilannya adalah placeholder server di `app/layout.tsx` (hanya build
 * native) di atas bidang indigo polos yang sama dengan splash native, jadi
 * sejak cat pertama di APK pengguna hanya melihat satu layar pembuka.
 * Komponen kecil ini hanya bertugas melepasnya — dan melepasnya saat
 * halaman pertama BENAR-BENAR siap, bukan sekadar `window.load`:
 *
 * - Dibuka di `/`: gerbang awal memeriksa sesi lalu mengantar ke dasbor
 *   (ada sesi) atau masuk (tidak ada sesi) — landing tidak pernah tampil
 *   di aplikasi. Overlay bertahan selama pemeriksaan itu, lalu memudar
 *   membuka halaman tujuannya langsung. Tidak ada layar antara.
 * - Dibuka langsung di halaman dalam/onboarding: overlay bertahan sampai
 *   `NativeGate` menerima data pengguna.
 * - Halaman statis lain (masuk, daftar, …): siap begitu termuat.
 *
 * Sinyal siap datang dari `lib/pembuka.ts`. Di web komponen ini langsung
 * berhenti (gerbang konstanta build `NATIVE`) dan placeholdernya pun tidak
 * pernah dirender. Bundel native yang kebetulan dibuka di peramban biasa
 * langsung melepas overlay (pemeriksaan jembatan Capacitor). Apa pun yang
 * terjadi overlay lepas sendiri paling lama ±9 detik — backend yang tidur
 * tidak boleh menahan aplikasi selamanya; di bawahnya layar tunggu gerbang
 * sesi memakai tampilan pembuka yang sama persis.
 */

const ID_PEMBUKA = "pembuka-arutha";

/** Rute yang halaman pertamanya baru siap sesudah pemeriksaan sesi. */
const RUTE_BUTUH_SESI = [
  "/",
  "/dashboard",
  "/quests",
  "/companion",
  "/codex",
  "/profile",
  "/settings",
  "/mail",
  "/bakat",
  "/admin",
  "/onboarding",
];

interface JembatanCapacitor {
  isNativePlatform?: () => boolean;
}

function sembunyikan(el: HTMLElement) {
  el.style.display = "none";
  el.setAttribute("aria-hidden", "true");
}

export function LayarPembukaNative() {
  useEffect(() => {
    if (!NATIVE) return;
    const ditemukan = document.getElementById(ID_PEMBUKA);
    if (!ditemukan) return;
    const el: HTMLElement = ditemukan;

    const jembatan = (window as { Capacitor?: JembatanCapacitor }).Capacitor;
    if (jembatan?.isNativePlatform && !jembatan.isNativePlatform()) {
      sembunyikan(el);
      return;
    }

    let sudahPudar = false;
    let timerPudar: number | undefined;
    let timerLepas: number | undefined;

    function pudar() {
      if (sudahPudar) return;
      sudahPudar = true;
      el.style.pointerEvents = "none";
      el.style.opacity = "0";
      el.setAttribute("aria-hidden", "true");
      // Disembunyikan, BUKAN dihapus dari DOM: node ini milik React, dan
      // menghapusnya sendiri membuat navigasi berikutnya gagal
      // (insertBefore/removeChild pada node yang sudah tidak ada).
      timerLepas = window.setTimeout(() => sembunyikan(el), 400);
    }

    function siap() {
      // Jeda minimum dari awal navigasi supaya logo sempat terbentuk dan
      // layar tidak berkedip bila sesi ternyata sudah siap seketika.
      const sisa = Math.max(0, 700 - performance.now());
      timerPudar = window.setTimeout(pudar, sisa);
    }

    const jalurAwal = normalisasiPathname(window.location.pathname);
    const butuhSinyal = RUTE_BUTUH_SESI.includes(jalurAwal);
    let lepasDengarkan: (() => void) | undefined;

    if (butuhSinyal && !pembukaSudahSiap()) {
      lepasDengarkan = dengarkanPembukaSiap(siap);
    } else if (document.readyState === "complete") {
      siap();
    } else {
      window.addEventListener("load", siap, { once: true });
    }

    // Batas keras: apa pun yang terjadi, overlay tidak menahan lebih lama.
    const timerBatas = window.setTimeout(pudar, 9000);

    return () => {
      window.removeEventListener("load", siap);
      lepasDengarkan?.();
      window.clearTimeout(timerPudar);
      window.clearTimeout(timerLepas);
      window.clearTimeout(timerBatas);
    };
  }, []);

  return null;
}

/**
 * Penanda siap untuk halaman tujuan gerbang awal yang tidak melewati
 * `NativeGate` (halaman masuk): begitu halaman ini terpasang, layar
 * pembuka boleh memudar membukanya. Di web tidak melakukan apa pun.
 */
export function SinyalPembukaSiap() {
  useEffect(() => {
    tandaiPembukaSiap();
  }, []);
  return null;
}
