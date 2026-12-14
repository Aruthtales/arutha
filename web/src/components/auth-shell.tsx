"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { LogoArutha } from "./logo-arutha";
import { kelasFontLanding } from "@/lib/fonts";

/**
 * Kerangka halaman auth (masuk, daftar, lupa & atur ulang kata sandi).
 *
 * Tujuannya satu: halaman auth terasa sekeluarga dengan landing — indigo
 * gelap tenang, bintang halus, kaca matte, judul serif gading — bukan
 * halaman terpisah bergaya lama. Di desktop ada panel merek di samping
 * formulir; di HP panel itu menyusut jadi baris merek ringkas di atas
 * supaya formulir langsung terlihat tanpa scroll panjang.
 *
 * Langit bintangnya versi ringan dari latar landing: digambar SEKALI ke
 * kanvas 2D (nebula, garis rasi, awan bintang emas/violet/gading), lalu
 * hanya digeser pelan dengan animasi transform CSS. Tidak ada loop
 * requestAnimationFrame, tidak ada Three.js. Animasi berhenti saat tab
 * tersembunyi dan mati sama sekali pada prefers-reduced-motion; konten
 * formulir tidak pernah menunggu animasi apa pun.
 */

/** Lima dimensi dengan warna pastel landing (lihat landing.css). */
const DIMENSI = [
  { label: "JIWA", warna: "var(--color-jiwa)" },
  { label: "RAGA", warna: "var(--color-raga)" },
  { label: "HARTA", warna: "var(--color-harta)" },
  { label: "ILMU", warna: "var(--color-ilmu)" },
  { label: "KARMA", warna: "var(--color-karma)" },
] as const;

/** Acak berbenih: susunan bintang sama di tiap kunjungan, tidak melompat. */
function acakBerbenih(benih: number) {
  let s = benih >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function LangitBintang() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    if (!canvas || !ctx) return;

    const PAD = 48;
    const gambar = () => {
      const lebar = window.innerWidth;
      const tinggi = window.innerHeight;
      /* DPR dibatasi 1,25 seperti landing: dekorasi lembut tidak butuh
         ketajaman retina penuh. */
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round((lebar + PAD * 2) * dpr);
      canvas.height = Math.round((tinggi + PAD * 2) * dpr);
      const g = ctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, lebar + PAD * 2, tinggi + PAD * 2);
      g.translate(PAD, PAD);
      const acak = acakBerbenih(20261214);

      const nebula: [string, number, number, number][] = [
        ["106,91,181", 0.16, 0.16, 0.18],
        ["198,164,99", 0.1, 0.86, 0.3],
        ["74,63,138", 0.14, 0.78, 0.82],
        ["141,127,196", 0.11, 0.1, 0.9],
      ];
      for (const [rgb, alfa, fx, fy] of nebula) {
        const r = Math.max(lebar, tinggi) * 0.55;
        const grad = g.createRadialGradient(lebar * fx, tinggi * fy, 0, lebar * fx, tinggi * fy, r);
        grad.addColorStop(0, `rgba(${rgb},${alfa})`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(-PAD, -PAD, lebar + PAD * 2, tinggi + PAD * 2);
      }

      const titik = Array.from({ length: 40 }, () => ({ x: acak() * lebar, y: acak() * tinggi }));
      g.strokeStyle = "rgba(169,155,201,.13)";
      g.lineWidth = 1;
      g.beginPath();
      titik.forEach((a, i) => {
        let best: { x: number; y: number } | null = null;
        let bd = Infinity;
        titik.forEach((b, j) => {
          if (i === j) return;
          const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (d < bd) {
            bd = d;
            best = b;
          }
        });
        if (best && bd < (lebar * 0.19) ** 2) {
          const b = best as { x: number; y: number };
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
        }
      });
      g.stroke();

      const skala = Math.min(1, (lebar * tinggi) / (1440 * 900));
      const awan: [number, string, number, number][] = [
        [360, "198,164,99", 1.5, 0.6],
        [260, "141,127,196", 1.9, 0.38],
        [190, "232,226,210", 1.1, 0.55],
      ];
      for (const [jumlah, rgb, rMaks, alfaMaks] of awan) {
        const n = Math.round(jumlah * Math.max(0.35, skala));
        for (let i = 0; i < n; i++) {
          const x = acak() * lebar;
          const y = acak() * tinggi;
          const r = 0.4 + acak() * rMaks;
          const alfa = alfaMaks * (0.35 + acak() * 0.65);
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fillStyle = `rgba(${rgb},${alfa.toFixed(3)})`;
          g.fill();
          if (acak() < 0.06) {
            g.beginPath();
            g.arc(x, y, r * 3.2, 0, Math.PI * 2);
            g.fillStyle = `rgba(${rgb},${(alfa * 0.16).toFixed(3)})`;
            g.fill();
          }
        }
      }
    };

    gambar();
    let lebarTerakhir = window.innerWidth;
    let tinggiTerakhir = window.innerHeight;

    /* Resize ditarik-tarik tidak menggambar ulang langit tiap piksel:
       tunggu berhenti sebentar, dan lewati perubahan yang sangat kecil —
       kanvasnya sendiri sudah dilebihkan 48px di tiap sisi. */
    let timerResize = 0;
    const onResize = () => {
      window.clearTimeout(timerResize);
      timerResize = window.setTimeout(() => {
        if (
          Math.abs(window.innerWidth - lebarTerakhir) < 24 &&
          Math.abs(window.innerHeight - tinggiTerakhir) < 24
        ) {
          return;
        }
        lebarTerakhir = window.innerWidth;
        tinggiTerakhir = window.innerHeight;
        gambar();
      }, 180);
    };
    /* Geseran bintang berhenti saat tab tersembunyi. */
    const onVisibilitas = () => {
      canvas.style.animationPlayState = document.hidden ? "paused" : "";
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilitas);
    return () => {
      window.clearTimeout(timerResize);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilitas);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="bintang-auth pointer-events-none fixed -top-12 -left-12 z-0 h-[calc(100%+96px)] w-[calc(100%+96px)]"
    />
  );
}

/** Kartu tarot motif CSS kecil untuk panel merek desktop — dekorasi saja. */
function TarotKecil({
  nomor = "XVII",
  nama = "The Star",
  className = "h-[168px] w-[98px] -rotate-[5deg] xl:h-[196px] xl:w-[114px]",
}: {
  nomor?: string;
  nama?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 rounded-[10px] border border-[rgba(198,164,99,.55)] shadow-[0_14px_30px_rgba(0,0,0,.45)] ${className}`}
      style={{
        background:
          "radial-gradient(125% 72% at 50% 0%, rgba(169,155,201,.2), transparent 62%), linear-gradient(168deg,#1c1f3c,#12142b 58%,#0e1024)",
      }}
    >
      <div className="absolute inset-[7px] flex flex-col items-center rounded-[6px] border border-[rgba(198,164,99,.34)] px-1.5 py-2 text-center">
        <span className="font-cormorant text-[13px] leading-none font-semibold tracking-[.18em] text-aurum">
          {nomor}
        </span>
        <span className="my-1.5 h-px w-[26px] bg-[linear-gradient(90deg,transparent,rgba(198,164,99,.7),transparent)]" />
        <svg
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="my-auto h-11 w-11 text-arcana-lembut"
          aria-hidden="true"
        >
          <path d="M32 8l5.6 15.4L54 25l-13 9.6 4.6 15.9L32 40.6 18.4 50.5 23 34.6 10 25l16.4-1.6z" />
          <circle cx="32" cy="32" r="3" />
        </svg>
        <span className="my-1.5 h-px w-[26px] bg-[linear-gradient(90deg,transparent,rgba(198,164,99,.7),transparent)]" />
        <span className="font-cormorant text-[10.5px] leading-tight font-semibold tracking-[.09em] text-gading uppercase">
          {nama}
        </span>
      </div>
    </div>
  );
}

/**
 * Radar lima dimensi samar di samping judul panel merek.
 *
 * Fungsinya mengisi ruang horizontal panel yang melebar di layar lebar
 * dengan motif yang memang milik Arutha, bukan dekorasi acak. Ia hanya
 * tampil mulai xl, saat kolom merek cukup lebar untuk menampungnya di
 * samping teks tanpa menambah tinggi komposisi.
 */
function RadarDimensi({ className = "" }: { className?: string }) {
  /* Titik sudut pentagon, mulai dari atas lalu searah jarum jam. */
  const sudut = DIMENSI.map((d, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / DIMENSI.length;
    return { ...d, x: 100 + 78 * Math.cos(a), y: 100 + 78 * Math.sin(a) };
  });
  const cincin = [78, 58, 38].map((r) =>
    DIMENSI.map((_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / DIMENSI.length;
      return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`;
    }).join(" "),
  );
  /* Bentuk isian ilustrasi — bukan data pengguna, jadi dibuat tidak rata
     supaya terbaca sebagai radar, bukan janji angka. */
  const isian = [0.82, 0.62, 0.48, 0.74, 0.58]
    .map((f, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / DIMENSI.length;
      return `${(100 + 78 * f * Math.cos(a)).toFixed(1)},${(100 + 78 * f * Math.sin(a)).toFixed(1)}`;
    })
    .join(" ");

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none items-center justify-center opacity-80 transition-opacity duration-500 ${className}`}
    >
      <svg
        viewBox="0 0 200 200"
        className="h-auto w-full max-w-[300px]"
        fill="none"
      >
        {cincin.map((titik) => (
          <polygon key={titik} points={titik} stroke="rgba(237,233,222,.13)" strokeWidth="1" />
        ))}
        {sudut.map((s) => (
          <line
            key={s.label}
            x1="100"
            y1="100"
            x2={s.x}
            y2={s.y}
            stroke="rgba(237,233,222,.09)"
            strokeWidth="1"
          />
        ))}
        <polygon
          points={isian}
          fill="rgba(141,127,196,.16)"
          stroke="rgba(183,168,232,.55)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        {sudut.map((s) => (
          <circle key={s.label} cx={s.x} cy={s.y} r="4" fill={s.warna} opacity=".9" />
        ))}
        <circle cx="100" cy="100" r="2.5" fill="var(--color-harta)" opacity=".85" />
      </svg>
    </div>
  );
}

/**
 * Elemen ambient di tepi layar lebar: cincin orbit besar yang sebagian
 * keluar layar dan kipas tarot kecil di kanan bawah. Keduanya hanya muncul
 * saat memang ada ruang kosong di sisi komposisi, dan mundur halus
 * (opacity) saat layar menyempit — formulir tidak pernah terganggu.
 */
function AmbientSisi() {
  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        fill="none"
        className="pointer-events-none fixed top-1/2 -left-56 z-0 hidden h-[560px] w-[560px] -translate-y-1/2 opacity-0 transition-opacity duration-700 lg:block min-[1500px]:opacity-70"
      >
        {[188, 148, 108, 68].map((r) => (
          <circle key={r} cx="200" cy="200" r={r} stroke="rgba(169,155,201,.14)" strokeWidth="1" />
        ))}
        <circle cx="200" cy="12" r="4" fill="var(--color-jiwa)" opacity=".8" />
        <circle cx="348" cy="200" r="3" fill="var(--color-harta)" opacity=".8" />
        <circle cx="92" cy="200" r="3" fill="var(--color-raga)" opacity=".8" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        fill="none"
        className="pointer-events-none fixed -right-60 -bottom-40 z-0 hidden h-[620px] w-[620px] opacity-0 transition-opacity duration-700 lg:block min-[1500px]:opacity-60"
      >
        {[188, 146, 104].map((r) => (
          <circle key={r} cx="200" cy="200" r={r} stroke="rgba(198,164,99,.13)" strokeWidth="1" />
        ))}
        <circle cx="200" cy="54" r="3.5" fill="var(--color-harta)" opacity=".85" />
        <circle cx="304" cy="200" r="3" fill="var(--color-ilmu)" opacity=".8" />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed right-7 bottom-8 z-0 hidden opacity-0 transition-opacity duration-700 min-[1680px]:flex min-[1680px]:opacity-45"
      >
        <TarotKecil
          nomor="XVIII"
          nama="The Moon"
          className="h-[132px] w-[77px] -rotate-[10deg] translate-x-5 translate-y-2"
        />
        <TarotKecil
          nomor="XIX"
          nama="The Sun"
          className="h-[132px] w-[77px] rotate-[8deg] -translate-x-2"
        />
      </div>
    </>
  );
}

/** Contoh misi harian di panel merek — ilustrasi suasana, bukan data pengguna. */
const CONTOH_MISI = [
  { dimensi: "JIWA", warna: "var(--color-jiwa)", misi: "Jurnal syukur 3 hal", xp: "+10 XP" },
  { dimensi: "RAGA", warna: "var(--color-raga)", misi: "Jalan kaki 20 menit", xp: "+15 XP" },
  { dimensi: "ILMU", warna: "var(--color-ilmu)", misi: "Baca buku 15 menit", xp: "+10 XP" },
] as const;

/** Baris merek ringkas untuk HP/tablet, di atas kartu formulir. */
function BarisMerekRingkas() {
  return (
    <div className="anim-fade mb-2.5 flex items-center gap-2.5 lg:hidden">
      <LogoArutha className="h-9" prioritas />
      <span className="min-w-0">
        <span className="block text-[17px] leading-tight font-extrabold tracking-[.02em] text-gading">
          ARUTHA
        </span>
        <span className="block text-[10px] font-semibold tracking-[.14em] text-redup uppercase">
          RPG Pengembangan Diri
        </span>
      </span>
    </div>
  );
}

/** Bilah lima dimensi ilustrasi untuk layar sangat lebar — bukan data pengguna. */
const BILAH_DIMENSI = [
  { label: "JIWA", warna: "var(--color-jiwa)", lebar: "82%" },
  { label: "RAGA", warna: "var(--color-raga)", lebar: "62%" },
  { label: "HARTA", warna: "var(--color-harta)", lebar: "48%" },
  { label: "ILMU", warna: "var(--color-ilmu)", lebar: "74%" },
  { label: "KARMA", warna: "var(--color-karma)", lebar: "58%" },
] as const;

function PanelBilahDimensi() {
  return (
    <div className="hidden w-[300px] shrink-0 rounded-2xl border border-white/10 bg-white/[.04] p-5 min-[1500px]:block">
      <p className="text-[10.5px] font-bold tracking-[.2em] text-aurum uppercase">
        Lima dimensi
      </p>
      <ul className="mt-3.5 space-y-3">
        {BILAH_DIMENSI.map((d) => (
          <li key={d.label} className="flex items-center gap-3 text-[11px] font-bold tracking-[.12em]">
            <span className="w-12 shrink-0 text-mist">{d.label}</span>
            <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[.07]">
              <span
                className="block h-full rounded-full opacity-80"
                style={{ width: d.lebar, backgroundColor: d.warna }}
              />
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3.5 border-t border-white/[.07] pt-2.5 text-xs leading-relaxed text-mist">
        Setiap misi menggerakkan satu dimensi.
      </p>
    </div>
  );
}

/** Panel contoh misi harian + tarot, pengisi bawah panel merek desktop. */
function PanelContohMisi() {
  return (
    <div className="mt-auto flex items-stretch gap-5 pt-6">
      <div className="min-w-0 flex-1 rounded-2xl border border-white/10 bg-white/[.04] p-4 xl:p-5">
        <p className="text-[10.5px] font-bold tracking-[.2em] text-aurum uppercase">
          Contoh misi harian
        </p>
        <ul className="mt-3 space-y-2.5">
          {CONTOH_MISI.map((m) => (
            <li key={m.misi} className="flex items-center gap-2.5 text-sm">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: m.warna }}
              />
              <span className="min-w-0 flex-1 truncate text-gading">{m.misi}</span>
              <span className="shrink-0 text-[10px] font-bold tracking-[.12em] text-redup">
                {m.dimensi}
              </span>
              <span className="shrink-0 text-xs font-semibold text-aurum">{m.xp}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 border-t border-white/[.07] pt-2.5 text-xs leading-relaxed text-mist">
          Delapan misi kecil tiap hari, disesuaikan dengan ritmemu.
        </p>
      </div>
      <PanelBilahDimensi />
      <div className="flex items-center">
        <TarotKecil />
      </div>
    </div>
  );
}

/**
 * Panel merek desktop: logo di atas, sambutan serif di tengah, contoh misi
 * + tarot di bawah — memenuhi tinggi kartu formulir supaya komposisinya
 * seimbang, tidak kosong di atas/bawah.
 */
function PanelMerek() {
  return (
    <section aria-label="Tentang Arutha" className="anim-fade hidden min-w-0 lg:flex lg:flex-col">
      <div className="flex items-center gap-3">
        <LogoArutha className="h-12" prioritas />
        <span>
          <span className="block text-[19px] leading-tight font-extrabold tracking-[.02em]">
            ARUTHA
          </span>
          <span className="block text-[10.5px] font-semibold tracking-[.14em] text-redup uppercase">
            RPG Pengembangan Diri
          </span>
        </span>
      </div>

      <div className="mt-[clamp(1.25rem,3.5vh,2.5rem)] flex min-w-0 items-center gap-[clamp(1.5rem,3vw,4rem)]">
        <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-[.22em] text-aurum uppercase">
          Lima dimensi, satu perjalanan
        </p>
        <p className="font-cormorant mt-3 max-w-[17ch] text-[clamp(2.25rem,1.1rem+2.7vw,3.85rem)] leading-[1.06] font-semibold text-gading">
          Hidupmu, naik level di lima dimensi sekaligus.
        </p>
        <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-mist xl:text-base">
          Misi harian kecil, XP yang adil, dan pendamping yang mengenal ritmemu.
          Masuk untuk melanjutkan, atau buat karakter barumu.
        </p>
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Lima dimensi Arutha">
          {DIMENSI.map((d) => (
            <li
              key={d.label}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.045] px-3 py-1.5 text-[11px] font-bold tracking-[.14em] text-gading"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: d.warna }}
              />
              {d.label}
            </li>
          ))}
        </ul>
        </div>
        <RadarDimensi className="hidden w-[clamp(200px,19vw,300px)] shrink-0 xl:flex" />
      </div>

      <PanelContohMisi />
    </section>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className={`latar-auth font-jakarta ${kelasFontLanding} relative min-h-dvh overflow-x-clip text-gading [color-scheme:dark]`}>
      <LangitBintang />
      <AmbientSisi />
      {/* Bulan redup, sama seperti landing. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-20 right-[5.5%] z-0 hidden h-[76px] w-[76px] rounded-full opacity-55 min-[1500px]:block"
        style={{
          background:
            "radial-gradient(circle at 36% 34%,#f4ecd8,#d9cba6 58%,#b7a67e)",
          boxShadow: "0 0 60px 18px rgba(230,214,170,.14), inset -14px -8px 24px rgba(90,76,44,.35)",
        }}
      />
      {/* Grain halus, sama seperti landing. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] opacity-[.04]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.9'/%3E%3C/svg%3E\")",
        }}
      />

      <main className="relative z-10 grid min-h-dvh place-items-center px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5 lg:px-[clamp(1.5rem,3vw,4rem)] lg:py-6">
        {/* Wadah melebar cair mengikuti layar (bukan berhenti di 980px):
            di 1920px komposisi mengisi ruang, di 1024px tetap proporsional.
            Kolom formulir ikut membesar terbatas supaya kartu tidak kurus
            di layar lebar, panel merek mengambil sisa ruangnya. */}
        <div className="w-full min-w-0 max-w-[420px] lg:grid lg:min-h-[min(840px,calc(100dvh-3rem))] lg:max-w-[min(100%,1600px)] lg:grid-cols-[minmax(0,1fr)_clamp(360px,30vw,460px)] lg:items-stretch lg:gap-[clamp(2.5rem,5vw,6rem)]">
          <BarisMerekRingkas />
          <PanelMerek />

          <div className="flex min-w-0 flex-col justify-center">
            {children}
            <p className="mt-1 text-center text-xs text-mist">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center px-2 transition hover:text-gading"
              >
                ← Kembali ke beranda
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
