"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NATIVE } from "@/lib/platform";
import { HurufA } from "@/components/wordmark-arutha";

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

const HURUF = ["R", "U", "T", "H", "A"];

/* --- Garis bintang jatuh: cahaya yang berpindah hero <-> navbar --- */

interface Jejak {
  kunci: number;
  dariX: number;
  dariY: number;
  dx: number;
  dy: number;
  sudut: number;
}

/**
 * Saat wordmark berpindah tempat (hero ke navbar atau sebaliknya), seberkas
 * garis bintang jatuh meluncur dari titik A asal ke titik A tujuan: kepala
 * bintang kecil bersinar di depan, ekor garis emas memudar di belakangnya.
 * Inilah "bersinar" yang dimaksud Zennn — cahaya yang bergeser dengan
 * garis jejak seperti bintang jatuh, bukan kilau pada teksnya.
 *
 * Posisi diukur nyata dari kedua wordmark saat perpindahan terjadi, jadi
 * garisnya selalu mendarat tepat di navbar/hero pada ukuran layar apa pun.
 * Mati pada `prefers-reduced-motion`.
 */
function JejakBintang() {
  const kini = useDocked();
  const [jejak, setJejak] = useState<Jejak | null>(null);
  const pertama = useRef(true);

  useEffect(() => {
    if (pertama.current) {
      pertama.current = false;
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hero = document.querySelector("[data-wm-hero]");
    const nav = document.querySelector("[data-wm-nav]");
    if (!hero || !nav) return;
    const rHero = hero.getBoundingClientRect();
    const rNav = nav.getBoundingClientRect();
    /* Titik A: tepi kiri wordmark, tengah vertikal hurufnya. Saat ambang
       terlewati, wordmark hero sebenarnya sudah berada di belakang navbar,
       jadi titik hero dijepit ke bawah navbar: garisnya meluncur NAIK masuk
       ke navbar (dan turun kembali saat gulir balik), searah huruf hero
       yang meluncur naik, bukan jatuh dari atas layar. */
    const titikNav = { x: rNav.left + 10, y: rNav.top + rNav.height / 2 };
    const yHero = Math.min(
      Math.max(rHero.top + rHero.height / 2, titikNav.y + 96),
      titikNav.y + 138,
    );
    const titikHero = { x: rHero.left + 16, y: yHero };
    const dari = kini ? titikHero : titikNav;
    const ke = kini ? titikNav : titikHero;
    const raf = requestAnimationFrame(() =>
      setJejak({
        kunci: Date.now(),
        dariX: dari.x,
        dariY: dari.y,
        dx: ke.x - dari.x,
        dy: ke.y - dari.y,
        sudut: (Math.atan2(ke.y - dari.y, ke.x - dari.x) * 180) / Math.PI,
      }),
    );
    return () => cancelAnimationFrame(raf);
  }, [kini]);

  if (!jejak) return null;
  return (
    <span
      key={jejak.kunci}
      className="wm-jejak"
      aria-hidden="true"
      onAnimationEnd={() => setJejak(null)}
      style={
        {
          left: jejak.dariX,
          top: jejak.dariY,
          "--dx": `${jejak.dx}px`,
          "--dy": `${jejak.dy}px`,
          "--sudut": `${jejak.sudut}deg`,
        } as React.CSSProperties
      }
    >
      <span className="wm-jejak-garis" />
      <span className="wm-jejak-garis wm-jejak-garis-2" />
    </span>
  );
}

/**
 * Wordmark besar di hero. Melewati ambang gulir, huruf-hurufnya meluncur
 * naik dan mengecil berurutan sementara wordmark ringkas di navbar
 * menerimanya, diantar garis bintang jatuh — ilusi satu logo berpindah
 * tempat, versi tenang Arutha.
 */
export function WordmarkHero() {
  const kini = useDocked();
  return (
    <p
      className="wordmark wordmark-hero"
      data-docked={kini || undefined}
      data-wm-hero=""
      role="img"
      aria-label="Arutha"
    >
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
    <>
    <JejakBintang />
    <nav className="glass" aria-label="Utama">
      <Link
        prefetch={false}
        className="brand"
        href="#atas"
        data-docked={kini || undefined}
      >
        <span className="wordmark wordmark-nav" data-wm-nav="" aria-hidden="true">
          <HurufA className="wm-a" />
          <span>RUTHA</span>
        </span>
        <span className="sr-only">Arutha, kembali ke atas</span>
        <small className="brand-sub" aria-hidden="true">Life RPG</small>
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
    </>
  );
}
