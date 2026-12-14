"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Rangka landing: gulir halus Lenis, wordmark hero, dan wordmark navbar
 * yang saling berpindah tempat mengikuti gulir (pola "docked logo").
 *
 * Wordmark-nya A sederhana rancangan baru (izin Zennn): dua goresan tegak
 * membentuk huruf A dengan bintang kecil emas redup sebagai palangnya —
 * nuansa tarot/bintang Arutha tanpa ornamen. Emblem lama yang ornate tidak
 * terbaca pada ukuran navbar, jadi A ini digambar vektor bersih yang tetap
 * jelas dari hero besar sampai navbar kecil.
 */

/* --- Keadaan "docked": wordmark hero sudah lewat, navbar mengambil alih --- */

const AMBANG_DOCK = 145;
let docked = false;
let terpasang = false;
const pendengar = new Set<() => void>();

function pasangPendengarGulir() {
  if (terpasang) return;
  terpasang = true;
  const periksa = () => {
    const kini = window.scrollY > AMBANG_DOCK;
    if (kini !== docked) {
      docked = kini;
      pendengar.forEach((f) => f());
    }
  };
  periksa();
  window.addEventListener("scroll", periksa, { passive: true });
}

function useDocked() {
  return useSyncExternalStore(
    (cb) => {
      pasangPendengarGulir();
      pendengar.add(cb);
      return () => pendengar.delete(cb);
    },
    () => docked,
    () => false,
  );
}

/* --- Lenis: gulir halus khusus landing --- */

/**
 * Lenis hanya dipasang di landing web. Mati pada `prefers-reduced-motion`
 * dan di aplikasi native; halaman dalam dan auth tidak pernah memuatnya.
 * Jangkar dalam halaman (#dimensi, #cara, #quest) ditangani Lenis sendiri
 * supaya tetap sampai tujuan dengan mulus.
 */
export function LandingScroll() {
  useEffect(() => {
    if (NATIVE) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let lenis: { raf: (t: number) => void; destroy: () => void } | null = null;
    let raf = 0;
    let batal = false;
    import("lenis").then(({ default: Lenis }) => {
      if (batal) return;
      lenis = new Lenis({ duration: 1.05, anchors: true });
      const putar = (t: number) => {
        lenis?.raf(t);
        raf = requestAnimationFrame(putar);
      };
      raf = requestAnimationFrame(putar);
    });
    return () => {
      batal = true;
      cancelAnimationFrame(raf);
      lenis?.destroy();
    };
  }, []);
  return null;
}

/* --- Wordmark A + RUTHA --- */

/** Huruf A sederhana: dua goresan, bintang emas kecil sebagai palang. */
function HurufA({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 30" className={className} aria-hidden="true" focusable="false">
      <path
        d="M13 2.5 L24 27.5 M13 2.5 L2 27.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M13 15.5 L15.6 19 L13 22.5 L10.4 19 Z" fill="var(--gold)" />
    </svg>
  );
}

const HURUF = ["R", "U", "T", "H", "A"];

/**
 * Wordmark besar di hero. Melewati ambang gulir, huruf-hurufnya memudar dan
 * mengecil berurutan (A ikut paling akhir) sementara wordmark ringkas di
 * navbar muncul — ilusi satu logo berpindah tempat, versi tenang Arutha.
 */
export function WordmarkHero() {
  const kini = useDocked();
  return (
    <p className="wordmark wordmark-hero" data-docked={kini || undefined} aria-label="Arutha">
      <span className="wm-huruf" style={{ "--i": 0 } as React.CSSProperties} aria-hidden="true">
        <HurufA className="wm-a" />
      </span>
      {HURUF.map((h, i) => (
        <span
          key={i}
          className="wm-huruf"
          style={{ "--i": i + 1 } as React.CSSProperties}
          aria-hidden="true"
        >
          {h}
        </span>
      ))}
    </p>
  );
}

/** Navbar landing dengan wordmark ringkas yang muncul saat hero terlewati. */
export function LandingNav({ mulai }: { mulai: string }) {
  const kini = useDocked();
  return (
    <nav className="glass" aria-label="Utama">
      <Link
        prefetch={false}
        className="brand"
        href="#atas"
        aria-label="Arutha, kembali ke atas"
        data-docked={kini || undefined}
      >
        <span className="wordmark wordmark-nav" aria-hidden="true">
          <HurufA className="wm-a" />
          <span>RUTHA</span>
        </span>
        <small className="brand-sub">Life RPG</small>
      </Link>
      <div className="nav-links">
        <a href="#dimensi">5 Dimensi</a>
        <a href="#cara">Cara Kerja</a>
        <a href="#quest">Quest Harian</a>
        <Link prefetch={false} href="/codex">
          Codex
        </Link>
      </div>
      <Link
        prefetch={false}
        className="btn btn-primary btn-sm"
        href={mulai}
        style={{ marginLeft: "auto" }}
      >
        Mulai Bermain
      </Link>
    </nav>
  );
}
