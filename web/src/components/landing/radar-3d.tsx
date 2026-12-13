"use client";

import { useEffect, useRef } from "react";
import { DIMS } from "./landing-data";

/**
 * Radar pentagon di kartu karakter: kipas nilai 5 dimensi, cincin orbit
 * emas/violet, 5 kartu mini dimensi yang mengorbit, debu bintang.
 * Nilai berubah -> kipas ikut berubah dengan transisi halus.
 *
 * Dulu dirender Three.js/WebGL pada 60fps dengan DPR sampai 2. Bersama
 * latar bintang, itu sumber Total Blocking Time 2.680 ms di PageSpeed
 * (Performance desktop 68): di mesin tanpa GPU, WebGL perangkat lunak
 * memblokir thread utama berkala. Radar ini sekarang digambar canvas 2D
 * dengan rasa yang sama — pentagon miring, orbit elips, kartu mini yang
 * mengecil/membesar mengikuti posisi orbitnya — dibatasi 20fps, DPR
 * maksimal 1,25, dan loop berhenti saat kartu di luar viewport atau tab
 * tersembunyi. Three.js tidak lagi masuk bundle landing sama sekali.
 */

const LABELS = [
  { key: "JIWA", color: "var(--jiwa)", left: "50%", top: "3%" },
  { key: "RAGA", color: "var(--raga)", left: "83%", top: "36%" },
  { key: "HARTA", color: "var(--harta)", left: "72%", top: "95%" },
  { key: "ILMU", color: "var(--ilmu)", left: "28%", top: "95%" },
  { key: "KARMA", color: "var(--karma)", left: "17%", top: "36%" },
];

export function Radar3D({ values }: { values: number[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const valuesRef = useRef(values);
  useEffect(() => {
    valuesRef.current = values;
  });

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let lebar = 0;
    let tinggi = 0;
    let dpr = 1;
    const ukur = () => {
      lebar = stage.clientWidth;
      tinggi = stage.clientHeight;
      if (!lebar || !tinggi) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.round(lebar * dpr);
      canvas.height = Math.round(tinggi * dpr);
    };
    ukur();

    /* Debu bintang tetap di sekitar radar. */
    let benih = 987654321;
    const acak = () => {
      benih = (benih * 1664525 + 1013904223) >>> 0;
      return benih / 4294967296;
    };
    const debu = Array.from({ length: 110 }, () => {
      const a = acak() * Math.PI * 2;
      const r = 0.18 + acak() * 0.82;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.78, r: 0.6 + acak() * 1.3, alfa: 0.25 + acak() * 0.45 };
    });

    /* Sprite kartu mini digambar sekali; tiap frame tinggal menempelnya
       dengan skala/rotasi orbit, bukan menggambar ulang teks dan bingkai. */
    const spriteKartu = DIMS.map((d) => {
      const c = document.createElement("canvas");
      c.width = 72;
      c.height = 108;
      const g = c.getContext("2d");
      if (g) {
        g.beginPath();
        g.roundRect(2, 2, 68, 104, 10);
        g.fillStyle = "#191b36";
        g.fill();
        g.strokeStyle = d.color;
        g.lineWidth = 2.4;
        g.stroke();
        g.beginPath();
        g.roundRect(8, 8, 56, 92, 7);
        g.strokeStyle = "rgba(198,164,99,.5)";
        g.lineWidth = 1.4;
        g.stroke();
        g.fillStyle = d.color;
        g.font = "700 34px Georgia, serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(d.key.charAt(0), 36, 42);
        g.fillStyle = "#e6e0cf";
        g.font = "800 13px sans-serif";
        g.fillText(d.key, 36, 76);
        g.fillStyle = "#c6a463";
        g.beginPath();
        g.arc(36, 92, 3.4, 0, Math.PI * 2);
        g.fill();
      }
      return c;
    });

    /* Nilai yang sedang ditampilkan, mengejar nilai tujuan tiap frame
       supaya kipas berubah halus saat quest diselesaikan. */
    const tampil = [...valuesRef.current];

    const gambar = (t: number) => {
      if (!lebar || !tinggi) return;
      const tujuan = valuesRef.current;
      for (let i = 0; i < tampil.length; i++) {
        tampil[i] += (tujuan[i] - tampil[i]) * (reduced ? 1 : 0.12);
        if (Math.abs(tujuan[i] - tampil[i]) < 0.05) tampil[i] = tujuan[i];
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, lebar, tinggi);
      const cx = lebar / 2;
      const cy = tinggi / 2 + (reduced ? 0 : Math.sin(t * 0.0006) * 3);
      const R = Math.min(lebar * 0.31, tinggi * 0.42);
      const miring = 0.86; /* pentagon dimiringkan seperti panggung 3D lama */
      const goyang = reduced ? 0 : Math.sin(t * 0.00035) * 0.035;

      const titik = (i: number, frac: number): [number, number] => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5 + goyang;
        return [cx + Math.cos(a) * R * frac, cy + Math.sin(a) * R * frac * miring];
      };

      /* Debu bintang. */
      for (const d of debu) {
        ctx.beginPath();
        ctx.arc(cx + d.x * R * 1.55, cy + d.y * R * 1.55, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(198,164,99,${d.alfa.toFixed(3)})`;
        ctx.fill();
      }

      /* Cincin orbit elips emas + violet, berputar sangat pelan. */
      const cincin = (rx: number, ry: number, putar: number, warna: string, alfa: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(putar);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = warna;
        ctx.globalAlpha = alfa;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
      };
      const putarOrbit = reduced ? 0.4 : t * 0.000045;
      cincin(R * 1.38, R * 0.52, -0.32 + Math.sin(t * 0.00008) * 0.05, "#c6a463", 0.4);
      cincin(R * 1.5, R * 0.62, 0.38 - Math.sin(t * 0.00006) * 0.05, "#8d7fc4", 0.28);

      /* Jaring pentagon + jari-jari. */
      for (const f of [0.25, 0.5, 0.75, 1]) {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const [x, y] = titik(i, f);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = f === 1 ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.1)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,.1)";
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const [x, y] = titik(i, 1);
        ctx.moveTo(cx, cy);
        ctx.lineTo(x, y);
      }
      ctx.stroke();

      /* Kipas nilai. */
      ctx.beginPath();
      DIMS.forEach((_, i) => {
        const [x, y] = titik(i, tampil[i] / 100);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(141,127,196,.3)";
      ctx.fill();
      ctx.strokeStyle = "rgba(217,203,166,.85)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      /* Titik dimensi + pijar lembut (lingkaran tembus, bukan shadowBlur
         yang mahal). */
      DIMS.forEach((d, i) => {
        const [x, y] = titik(i, tampil[i] / 100);
        const denyut = reduced ? 1 : 1 + Math.sin(t * 0.002 + i * 1.4) * 0.18;
        ctx.beginPath();
        ctx.arc(x, y, 9 * denyut, 0, Math.PI * 2);
        ctx.fillStyle = d.color + "33";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, 3.6 * denyut, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
      });

      /* Kartu mini dimensi mengorbit: yang di belakang digambar dulu,
         lebih kecil dan lebih redup, supaya terasa berputar mengelilingi
         radar seperti versi Three.js-nya. */
      const kartu = DIMS.map((d, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5 + putarOrbit * 5;
        const z = Math.sin(a);
        return {
          d,
          i,
          x: cx + Math.cos(a) * R * 1.42,
          y: cy + Math.sin(a) * R * 1.02 + (reduced ? 0 : Math.sin(t * 0.001 + i * 1.35) * 4),
          z,
          skala: 0.78 + (z + 1) * 0.16,
          miringKartu: reduced ? 0 : Math.sin(t * 0.0008 + i * 1.35) * 0.09,
        };
      }).sort((a, b) => a.z - b.z);

      for (const k of kartu) {
        const w = 30 * k.skala;
        const h = 45 * k.skala;
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.rotate(k.miringKartu);
        ctx.globalAlpha = 0.55 + (k.z + 1) * 0.22;
        ctx.drawImage(spriteKartu[k.i], -w / 2, -h / 2, w, h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    gambar(0);

    /* Loop 20fps yang hanya jalan saat panggung terlihat. */
    let raf = 0;
    let jalan = false;
    let frameTerakhir = 0;
    const loop = (t: number) => {
      if (!jalan) return;
      raf = requestAnimationFrame(loop);
      if (t - frameTerakhir < 50 || document.hidden) return;
      frameTerakhir = t;
      gambar(t);
    };
    const mulai = () => {
      if (jalan || reduced) return;
      jalan = true;
      raf = requestAnimationFrame(loop);
    };
    const berhenti = () => {
      jalan = false;
      cancelAnimationFrame(raf);
    };

    let io: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window && !reduced) {
      io = new IntersectionObserver(
        (en) => {
          if (en[0].isIntersecting) mulai();
          else berhenti();
        },
        { rootMargin: "80px" },
      );
      io.observe(stage);
    } else if (!reduced) {
      mulai();
    }

    /* Nilai berubah saat diam (reduced motion / di luar layar): gambar
       ulang satu frame supaya kipas tetap benar. */
    const cekNilai = window.setInterval(() => {
      const tujuan = valuesRef.current;
      if (!jalan && tampil.some((v, i) => Math.abs(v - tujuan[i]) > 0.05)) {
        gambar(performance.now());
      }
    }, 400);

    let timerResize = 0;
    const onResize = () => {
      window.clearTimeout(timerResize);
      timerResize = window.setTimeout(() => {
        ukur();
        gambar(performance.now());
      }, 140);
    };
    window.addEventListener("resize", onResize);

    return () => {
      berhenti();
      io?.disconnect();
      window.clearInterval(cekNilai);
      window.clearTimeout(timerResize);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div className="stage" id="stage" ref={stageRef}>
      <canvas id="radar3d" ref={canvasRef} role="img" aria-label="Radar lima dimensi karakter" />
      {LABELS.map((l) => (
        <span key={l.key} className="lbl" style={{ "--c": l.color, left: l.left, top: l.top } as React.CSSProperties}>
          {l.key}
        </span>
      ))}
    </div>
  );
}
