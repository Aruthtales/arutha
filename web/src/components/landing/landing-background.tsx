"use client";

import { useEffect, useRef } from "react";
import { TAROT } from "./landing-data";

/**
 * Latar landing: langit bintang canvas 2D (awan emas/violet/gading, garis
 * rasi, nebula, parallax mouse), bulan, grain, dan 22 kartu tarot CSS/SVG
 * yang melayang di tepi mengikuti progres scroll.
 *
 * Dulu latar ini dirender Three.js/WebGL layar penuh pada 60fps. Di
 * PageSpeed itu menjadi long task berkala dan Total Blocking Time 2.680 ms
 * (Performance desktop 68), padahal tampilannya cuma titik, garis, dan
 * gradasi — semua bisa digambar canvas 2D. Langit digambar SEKALI ke
 * kanvas yang sedikit lebih besar dari layar; tiap frame hanya menggeser
 * kanvas itu dengan transform (kerja compositor, bukan repaint), dibatasi
 * 20fps, dan loop berhenti saat tab tersembunyi. Hasil visualnya setara,
 * kerja thread
 * utamanya jauh lebih ringan, dan Three.js tidak lagi masuk bundle landing.
 *
 * Juga memasang kelas `js` di <html> dan observer reveal/stagger.
 */

interface Bintang {
  x: number;
  y: number;
  r: number;
  warna: string;
  alfa: number;
  fase: number;
}

/** Acak berbenih: susunan bintang sama di tiap kunjungan, tidak melompat. */
function acakBerbenih(benih: number) {
  let s = benih >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function LandingBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tarotEls = useRef<(HTMLElement | null)[]>([]);
  const lapisanJatuhRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.add("js");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* --- Reveal / stagger: tambah .in saat masuk viewport --- */
    document.querySelectorAll(".arutha-landing .stagger").forEach((box) => {
      Array.prototype.forEach.call(box.children, (el: Element, i: number) => {
        (el as HTMLElement).style.setProperty("--i", String(i));
      });
    });
    const revealEls = document.querySelectorAll(
      ".arutha-landing .reveal:not(.in), .arutha-landing .stagger",
    );
    let io: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window && !reduced) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (en.isIntersecting) {
              en.target.classList.add("in");
              io?.unobserve(en.target);
            }
          });
        },
        { threshold: 0.14, rootMargin: "0px 0px -6% 0px" },
      );
      revealEls.forEach((el) => io?.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add("in"));
    }

    /* --- Progres scroll (diperhalus) untuk tarot + parallax bintang --- */
    let scrollProg = 0;
    let progSmooth = 0;
    const measureScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      scrollProg = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };
    measureScroll();

    /* --- Kartu tarot: posisi + opasitas mengikuti progres scroll.
       Kartu yang sudah tersembunyi tidak ditulis ulang gayanya. --- */
    const opTerakhir = new Float32Array(TAROT.length).fill(-1);
    const paintTarot = (t: number) => {
      const els = tarotEls.current;
      if (!els.length) return;
      const vh = window.innerHeight;
      const mobile = window.innerWidth <= 680;
      const maxOp = mobile ? 0.4 : 0.92;
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        if (!el) continue;
        const p = i / (els.length - 1);
        const rel = p - progSmooth;
        const op = Math.max(0, 1 - Math.abs(rel) * 3.4) * maxOp;
        if (op <= 0.01 && opTerakhir[i] <= 0.01) continue;
        opTerakhir[i] = op;
        const y = vh * 0.5 + rel * vh * 1.5 - (mobile ? 48 : 76);
        const bob = reduced ? 0 : Math.sin(t * 0.0007 + i * 1.7) * 9;
        const sway = reduced ? 0 : Math.cos(t * 0.0005 + i * 2.3) * 6;
        const rot = (i % 2 === 0 ? -1 : 1) * (6 + (i % 3) * 2.5) + rel * 26;
        el.style.transform = `translate(${sway.toFixed(1)}px,${(y + bob).toFixed(1)}px) rotate(${rot.toFixed(2)}deg)`;
        el.style.opacity = op.toFixed(3);
        el.style.visibility = op <= 0.01 ? "hidden" : "visible";
      }
    };

    /* --- Langit bintang canvas 2D --- */
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d") ?? null;
    let lebar = 0;
    let tinggi = 0;
    let dpr = 1;
    const PAD = 48;

    const bangunLapisan = () => {
      if (!canvas || !ctx) return;
      lebar = window.innerWidth;
      tinggi = window.innerHeight;
      /* DPR dibatasi 1,25: latar ini dekorasi lembut, ketajaman retina
         penuh hanya membakar CPU/GPU tanpa beda yang terlihat. */
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round((lebar + PAD * 2) * dpr);
      canvas.height = Math.round((tinggi + PAD * 2) * dpr);
      const g = ctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, lebar + PAD * 2, tinggi + PAD * 2);
      g.translate(PAD, PAD);
      const acak = acakBerbenih(20261213);

      const nebula: [string, number, number, number][] = [
        ["106,91,181", 0.16, 0.18, 0.62],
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

      const titik = Array.from({ length: 46 }, () => ({ x: acak() * lebar, y: acak() * tinggi }));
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
        [420, "198,164,99", 1.5, 0.6],
        [300, "141,127,196", 1.9, 0.38],
        [220, "232,226,210", 1.1, 0.55],
      ];
      for (const [jumlah, rgb, rMaks, alfaMaks] of awan) {
        const n = Math.round(jumlah * Math.max(0.35, skala));
        for (let i = 0; i < n; i++) {
          const b: Bintang = {
            x: acak() * lebar,
            y: acak() * tinggi,
            r: 0.4 + acak() * rMaks,
            warna: rgb,
            alfa: alfaMaks * (0.35 + acak() * 0.65),
            fase: acak() * Math.PI * 2,
          };
          g.beginPath();
          g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          g.fillStyle = `rgba(${b.warna},${b.alfa.toFixed(3)})`;
          g.fill();
          /* Sebagian kecil bintang diberi pijar lembut supaya langit
             tidak terasa datar walau kanvasnya statis. */
          if (acak() < 0.06) {
            g.beginPath();
            g.arc(b.x, b.y, b.r * 3.2, 0, Math.PI * 2);
            g.fillStyle = `rgba(${b.warna},${(b.alfa * 0.16).toFixed(3)})`;
            g.fill();
          }
        }
      }
    };

    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;
    const onPointer = (e: PointerEvent) => {
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
    };

    /* Parallax hanya menggeser kanvas statis dengan transform: compositor
       yang bekerja, tidak ada repaint layar penuh tiap frame. */
    const gambarLangit = () => {
      if (!canvas) return;
      const geserX = reduced ? 0 : -mx * 14;
      const geserY = reduced ? 0 : -my * 10 - progSmooth * 36;
      canvas.style.transform = `translate3d(${geserX.toFixed(1)}px,${geserY.toFixed(1)}px,0)`;
    };

    bangunLapisan();
    gambarLangit();
    paintTarot(0);

    let raf = 0;
    let frameTerakhir = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (t - frameTerakhir < 50) return;
      frameTerakhir = t;
      progSmooth += (scrollProg - progSmooth) * 0.07;
      mx += (tx - mx) * 0.03;
      my += (ty - my) * 0.03;
      paintTarot(t);
      if (!document.hidden) gambarLangit();
    };

    let rafScroll = 0;
    const onScroll = () => {
      measureScroll();
      if (reduced && !rafScroll) {
        rafScroll = requestAnimationFrame(() => {
          rafScroll = 0;
          progSmooth = scrollProg;
          paintTarot(0);
          gambarLangit();
        });
      }
    };
    let timerResize = 0;
    const onResize = () => {
      measureScroll();
      window.clearTimeout(timerResize);
      timerResize = window.setTimeout(() => {
        bangunLapisan();
        gambarLangit();
        paintTarot(performance.now());
      }, 160);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    if (!reduced) {
      window.addEventListener("pointermove", onPointer, { passive: true });
      raf = requestAnimationFrame(loop);
    }

    /* --- Bintang jatuh ambient: sesekali seberkas garis cahaya tipis
       melintas di latar, seperti di video referensi Zennn. Jarang dan
       halus, emas/gading redup. Hanya lahir saat tab terlihat; elemennya
       dibuang begitu animasinya selesai. Mati pada reduced-motion. --- */
    let timerJatuh = 0;
    const lahirkanBintangJatuh = () => {
      timerJatuh = window.setTimeout(lahirkanBintangJatuh, 4200 + Math.random() * 5200);
      const lapisan = lapisanJatuhRef.current;
      if (!lapisan || document.hidden) return;
      const el = document.createElement("span");
      el.className = "bintang-jatuh";
      const dariKanan = Math.random() < 0.72;
      const x = window.innerWidth * (dariKanan ? 0.45 + Math.random() * 0.55 : Math.random() * 0.4);
      const y = window.innerHeight * (Math.random() * 0.42);
      const sudut = dariKanan ? 148 + Math.random() * 14 : 18 + Math.random() * 14;
      const jarak = 240 + Math.random() * 220;
      const rad = (sudut * Math.PI) / 180;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.setProperty("--dx", `${Math.cos(rad) * jarak}px`);
      el.style.setProperty("--dy", `${Math.sin(rad) * jarak}px`);
      el.style.setProperty("--sudut", `${sudut}deg`);
      el.style.setProperty("--panjang", `${130 + Math.random() * 90}px`);
      el.addEventListener("animationend", () => el.remove(), { once: true });
      lapisan.appendChild(el);
    };
    if (!reduced) {
      timerJatuh = window.setTimeout(lahirkanBintangJatuh, 1600);
    }

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(rafScroll);
      window.clearTimeout(timerResize);
      window.clearTimeout(timerJatuh);
      io?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <>
      <canvas id="stars" ref={canvasRef} aria-hidden="true" />
      <div className="lapisan-bintang-jatuh" ref={lapisanJatuhRef} aria-hidden="true" />
      <div className="moon" aria-hidden="true" />
      <div id="tarotLayer" aria-hidden="true">
        {TAROT.map((t, i) => (
          <article
            key={t.num}
            className={`tarot ${i % 2 === 0 ? "left" : "right"}`}
            style={{ "--a": t.accent } as React.CSSProperties}
            ref={(el) => {
              tarotEls.current[i] = el;
            }}
          >
            <div className="t-frame">
              <span className="t-num">{t.num}</span>
              <span className="t-rule" />
              <span className="t-art">
                <svg
                  viewBox="0 0 64 64"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: t.motif }}
                />
              </span>
              <span className="t-rule" />
              <span className="t-name">{t.name}</span>
            </div>
          </article>
        ))}
      </div>
      <div className="grain" aria-hidden="true" />
    </>
  );
}
