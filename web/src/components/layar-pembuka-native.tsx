"use client";

import { useEffect } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Pengendali layar pembuka khusus aplikasi Android.
 *
 * Tampilannya sendiri adalah placeholder server di `app/layout.tsx` yang
 * hanya dirender pada build native, sehingga sudah menutupi layar sejak
 * cat pertama di dalam APK. Komponen kecil ini hanya bertugas melepasnya:
 *
 * - Di web ia langsung berhenti (gerbang konstanta build `NATIVE`), tidak
 *   mengunduh apa pun, dan placeholdernya pun tidak pernah dirender —
 *   bundel login/landing tidak ikut berat.
 * - Di aplikasi, platform diperiksa ulang lewat jembatan Capacitor yang
 *   disuntikkan WebView (`window.Capacitor`): bundel native yang kebetulan
 *   dibuka di peramban biasa langsung melepas overlay.
 * - Overlay memudar begitu halaman selesai dimuat (jeda minimum 450 ms
 *   supaya tidak berkedip) dan apa pun yang terjadi lepas sendiri paling
 *   lama ±1,8 detik — ia tidak pernah menahan aplikasi.
 */

const ID_PEMBUKA = "pembuka-arutha";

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

    const mulai = performance.now();
    let timerPudar: number | undefined;
    let timerLepas: number | undefined;

    function pudar() {
      el.style.pointerEvents = "none";
      el.style.opacity = "0";
      el.setAttribute("aria-hidden", "true");
      // Disembunyikan, BUKAN dihapus dari DOM: node ini milik React, dan
      // menghapusnya sendiri membuat navigasi berikutnya gagal
      // (insertBefore/removeChild pada node yang sudah tidak ada).
      timerLepas = window.setTimeout(() => sembunyikan(el), 400);
    }

    function siap() {
      const sisa = Math.max(0, 450 - (performance.now() - mulai));
      timerPudar = window.setTimeout(pudar, sisa);
    }

    if (document.readyState === "complete") siap();
    else window.addEventListener("load", siap, { once: true });

    // Batas keras: apa pun yang terjadi, overlay tidak menahan lebih lama.
    const timerBatas = window.setTimeout(pudar, 1800);

    return () => {
      window.removeEventListener("load", siap);
      window.clearTimeout(timerPudar);
      window.clearTimeout(timerLepas);
      window.clearTimeout(timerBatas);
    };
  }, []);

  return null;
}
