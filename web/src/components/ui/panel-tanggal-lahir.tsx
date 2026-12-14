"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * Panel kalender tanggal lahir bergaya Arutha, pengganti kalender bawaan
 * Android/peramban (yang hijau dan asing dari identitas indigo Arutha).
 *
 * Dimuat malas dari `pemilih-tanggal-lahir.tsx`: panel ini hanya diunduh
 * saat pengguna benar-benar membukanya, jadi bundel login/landing tidak
 * ikut berat. Nilai yang dikembalikan tetap "YYYY-MM-DD", sama persis
 * dengan yang dulu dihasilkan `<input type="date">`, sehingga format yang
 * dikirim ke backend tidak berubah.
 *
 * Tahun lahir jauh ke belakang dipilih lewat daftar tahun/bulan (bukan
 * mengetuk panah bulan ratusan kali). Keyboard: panah menggeser hari,
 * PageUp/PageDown menggeser bulan, Home/End ke awal/akhir minggu,
 * Enter memilih, Esc menutup tanpa mengubah.
 */

export const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const NAMA_HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

/** Tahun paling awal yang ditawarkan; cukup jauh untuk tanggal lahir siapa pun. */
const TAHUN_AWAL = 1900;

interface Tanggal {
  tahun: number;
  bulan: number; // 0-11
  hari: number;
}

export function uraiTanggal(nilai: string): Tanggal | null {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nilai);
  if (!cocok) return null;
  const tanggal = {
    tahun: Number(cocok[1]),
    bulan: Number(cocok[2]) - 1,
    hari: Number(cocok[3]),
  };
  if (tanggal.bulan < 0 || tanggal.bulan > 11 || tanggal.hari < 1 || tanggal.hari > 31) {
    return null;
  }
  return tanggal;
}

export function formatNilai({ tahun, bulan, hari }: Tanggal): string {
  const dua = (n: number) => String(n).padStart(2, "0");
  return `${tahun}-${dua(bulan + 1)}-${dua(hari)}`;
}

/** "14 Desember 2008" untuk tombol pemicu dan label aksesibel. */
export function formatTanggalPanjang(nilai: string): string {
  const t = uraiTanggal(nilai);
  return t ? `${t.hari} ${NAMA_BULAN[t.bulan]} ${t.tahun}` : "";
}

function hariIni(): Tanggal {
  const kini = new Date();
  return { tahun: kini.getFullYear(), bulan: kini.getMonth(), hari: kini.getDate() };
}

function jumlahHari(tahun: number, bulan: number): number {
  return new Date(tahun, bulan + 1, 0).getDate();
}

/** Senin = 0 … Minggu = 6, mengikuti kebiasaan kalender Indonesia. */
function hariDalamMinggu(tahun: number, bulan: number, hari: number): number {
  return (new Date(tahun, bulan, hari).getDay() + 6) % 7;
}

function geserHari(t: Tanggal, delta: number): Tanggal {
  const d = new Date(t.tahun, t.bulan, t.hari + delta);
  return { tahun: d.getFullYear(), bulan: d.getMonth(), hari: d.getDate() };
}

function geserBulan(t: Tanggal, delta: number): Tanggal {
  const total = t.tahun * 12 + t.bulan + delta;
  const tahun = Math.floor(total / 12);
  const bulan = total % 12;
  return { tahun, bulan, hari: Math.min(t.hari, jumlahHari(tahun, bulan)) };
}

function banding(a: Tanggal, b: Tanggal): number {
  return a.tahun - b.tahun || a.bulan - b.bulan || a.hari - b.hari;
}

export default function PanelTanggalLahir({
  nilai,
  onPilih,
  onTutup,
}: {
  /** Nilai kini "YYYY-MM-DD", atau "" bila belum dipilih. */
  nilai: string;
  onPilih: (nilai: string) => void;
  onTutup: () => void;
}) {
  const batas = useMemo(() => hariIni(), []);
  const awal = uraiTanggal(nilai);
  // Tanpa nilai awal, buka di tahun yang masuk akal untuk tanggal lahir
  // (sekitar 18 tahun lalu) supaya lompatan tahunnya pendek.
  const [draf, setDraf] = useState<Tanggal>(
    awal ?? { tahun: batas.tahun - 18, bulan: batas.bulan, hari: 1 },
  );
  const [tampil, setTampil] = useState({ tahun: draf.tahun, bulan: draf.bulan });
  const panelRef = useRef<HTMLDivElement>(null);
  const hariRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const fokusAwal = useRef(true);

  const daftarTahun = useMemo(() => {
    const tahun: number[] = [];
    for (let t = batas.tahun; t >= TAHUN_AWAL; t -= 1) tahun.push(t);
    return tahun;
  }, [batas.tahun]);

  // Fokus masuk ke hari terpilih saat panel dibuka, supaya keyboard
  // langsung bisa menggeser tanggal tanpa menab berkali-kali.
  useEffect(() => {
    if (!fokusAwal.current) return;
    fokusAwal.current = false;
    hariRef.current.get(formatNilai(draf))?.focus({ preventScroll: true });
    // Hanya sekali saat panel dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kunci gulir latar selama lembar terbuka di HP.
  useEffect(() => {
    const lama = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = lama;
    };
  }, []);

  function pindahKe(tujuan: Tanggal, fokus = true) {
    const terjepit =
      banding(tujuan, batas) > 0
        ? batas
        : tujuan.tahun < TAHUN_AWAL
          ? { tahun: TAHUN_AWAL, bulan: 0, hari: 1 }
          : tujuan;
    setDraf(terjepit);
    setTampil({ tahun: terjepit.tahun, bulan: terjepit.bulan });
    if (fokus) {
      // Tombol harinya baru ada setelah render bulan tujuan.
      requestAnimationFrame(() =>
        hariRef.current.get(formatNilai(terjepit))?.focus({ preventScroll: true }),
      );
    }
  }

  function padaKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onTutup();
      return;
    }
    // Panah di dalam daftar tahun/bulan biarlah bekerja bawaan <select>.
    if ((event.target as HTMLElement).tagName === "SELECT") return;
    const langkah: Record<string, Tanggal> = {
      ArrowLeft: geserHari(draf, -1),
      ArrowRight: geserHari(draf, 1),
      ArrowUp: geserHari(draf, -7),
      ArrowDown: geserHari(draf, 7),
      Home: geserHari(draf, -hariDalamMinggu(draf.tahun, draf.bulan, draf.hari)),
      End: geserHari(draf, 6 - hariDalamMinggu(draf.tahun, draf.bulan, draf.hari)),
      PageUp: geserBulan(draf, event.shiftKey ? -12 : -1),
      PageDown: geserBulan(draf, event.shiftKey ? 12 : 1),
    };
    const tujuan = langkah[event.key];
    if (tujuan) {
      event.preventDefault();
      pindahKe(tujuan);
    }
  }

  /** Jaga fokus tetap di dalam panel saat menab (dialog modal). */
  function jagaFokus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) return;
    const bisaFokus = panelRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), select:not([disabled])',
    );
    if (bisaFokus.length === 0) return;
    const pertama = bisaFokus[0];
    const terakhir = bisaFokus[bisaFokus.length - 1];
    if (event.shiftKey && document.activeElement === pertama) {
      event.preventDefault();
      terakhir.focus();
    } else if (!event.shiftKey && document.activeElement === terakhir) {
      event.preventDefault();
      pertama.focus();
    }
  }

  const kosongAwal = hariDalamMinggu(tampil.tahun, tampil.bulan, 1);
  const totalHari = jumlahHari(tampil.tahun, tampil.bulan);
  const bulanTerakhir = tampil.tahun === batas.tahun && tampil.bulan === batas.bulan;
  const bulanPertama = tampil.tahun === TAHUN_AWAL && tampil.bulan === 0;

  const kelasPilih =
    "h-11 min-w-0 flex-1 appearance-none rounded-xl border border-line bg-void2/70 px-3 text-sm font-medium text-gading transition focus:border-aurum/70 focus:outline-none focus:ring-2 focus:ring-aurum/25 [&>option]:bg-surface";

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-void/70 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onTutup();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Pilih tanggal lahir"
        onKeyDown={(event) => {
          padaKeyboard(event);
          jagaFokus(event);
        }}
        className="anim-rise max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-t-[1.75rem] border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-18px_60px_rgba(6,4,18,.55)] sm:rounded-[1.75rem] sm:pb-5"
        style={{
          backgroundImage:
            "linear-gradient(165deg, color-mix(in oklab, var(--color-gading) 7%, var(--color-surface)), var(--color-surface) 58%)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-aurum">
              Tanggal lahir
            </p>
            <p className="mt-1 text-lg font-semibold leading-snug text-gading" aria-live="polite">
              {formatTanggalPanjang(formatNilai(draf))}
            </p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            aria-label="Tutup pemilih tanggal"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-surface2/60 text-mist transition hover:text-gading"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {/* Lompat cepat: tahun dan bulan dipilih langsung, bukan digeser
            satu-satu dari hari ini sampai tahun lahir. */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={bulanPertama}
            onClick={() => pindahKe(geserBulan({ ...draf, ...tampil }, -1), false)}
            aria-label="Bulan sebelumnya"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface2/60 text-mist transition hover:text-gading disabled:opacity-40"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <label className="sr-only" htmlFor="bulan-lahir">
            Bulan lahir
          </label>
          <select
            id="bulan-lahir"
            className={kelasPilih}
            value={tampil.bulan}
            onChange={(event) => {
              const bulan = Number(event.target.value);
              pindahKe(
                {
                  tahun: tampil.tahun,
                  bulan,
                  hari: Math.min(draf.hari, jumlahHari(tampil.tahun, bulan)),
                },
                false,
              );
            }}
          >
            {NAMA_BULAN.map((nama, i) => (
              <option key={nama} value={i} disabled={tampil.tahun === batas.tahun && i > batas.bulan}>
                {nama}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="tahun-lahir">
            Tahun lahir
          </label>
          <select
            id="tahun-lahir"
            className={kelasPilih}
            value={tampil.tahun}
            onChange={(event) => {
              const tahun = Number(event.target.value);
              const bulan =
                tahun === batas.tahun ? Math.min(tampil.bulan, batas.bulan) : tampil.bulan;
              pindahKe(
                { tahun, bulan, hari: Math.min(draf.hari, jumlahHari(tahun, bulan)) },
                false,
              );
            }}
          >
            {daftarTahun.map((tahun) => (
              <option key={tahun} value={tahun}>
                {tahun}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={bulanTerakhir}
            onClick={() => pindahKe(geserBulan({ ...draf, ...tampil }, 1), false)}
            aria-label="Bulan berikutnya"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line bg-surface2/60 text-mist transition hover:text-gading disabled:opacity-40"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1" aria-hidden>
          {NAMA_HARI.map((nama) => (
            <span
              key={nama}
              className="grid h-8 place-items-center text-[11px] font-semibold uppercase tracking-wider text-redup"
            >
              {nama}
            </span>
          ))}
        </div>

        <div
          className="grid grid-cols-7 gap-1"
          role="group"
          aria-label={`${NAMA_BULAN[tampil.bulan]} ${tampil.tahun}`}
        >
          {Array.from({ length: kosongAwal }, (_, i) => (
            <span key={`kosong-${i}`} aria-hidden />
          ))}
          {Array.from({ length: totalHari }, (_, i) => i + 1).map((hari) => {
            const tanggal = { tahun: tampil.tahun, bulan: tampil.bulan, hari };
            const kunci = formatNilai(tanggal);
            const terpilih = banding(tanggal, draf) === 0;
            const hariIniKah = banding(tanggal, batas) === 0;
            const masaDepan = banding(tanggal, batas) > 0;
            return (
              <button
                key={kunci}
                ref={(el) => {
                  if (el) hariRef.current.set(kunci, el);
                  else hariRef.current.delete(kunci);
                }}
                type="button"
                disabled={masaDepan}
                tabIndex={terpilih ? 0 : -1}
                aria-pressed={terpilih}
                aria-label={formatTanggalPanjang(kunci)}
                onClick={() => setDraf(tanggal)}
                onDoubleClick={() => onPilih(kunci)}
                className={cn(
                  "grid aspect-square min-h-11 place-items-center rounded-full text-sm transition",
                  terpilih
                    ? "bg-aurum font-bold text-void shadow-[0_6px_18px_rgba(198,164,99,.35)]"
                    : "text-isi hover:bg-surface2 hover:text-gading",
                  hariIniKah && !terpilih && "ring-1 ring-inset ring-aurum/60",
                  masaDepan && "cursor-not-allowed text-redup/40 hover:bg-transparent",
                )}
              >
                {hari}
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onTutup}
            className="h-12 flex-1 rounded-xl border border-line bg-surface2/60 text-sm font-semibold text-gading transition hover:border-aurum/50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onPilih(formatNilai(draf))}
            className="h-12 flex-[1.4] rounded-xl bg-arcana-kuat text-sm font-semibold text-gading transition hover:bg-arcana2 active:scale-[0.99]"
          >
            Pakai tanggal ini
          </button>
        </div>
      </div>
    </div>
  );
}
