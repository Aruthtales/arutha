"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Flame, HeartHandshake, Mail, Settings, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/hooks/use-me";
import { NATIVE, PREFETCH_NAV } from "@/lib/platform";
import type { ChatLog } from "@/lib/types";
import { NAMA_PENDAMPING } from "@/lib/types";
import { CompanionChat } from "./companion-chat";
import { MentalCheck } from "./mental-check";

/**
 * Ruang obrolan Pendamping.
 *
 * Halaman ini sengaja lepas dari rangka Arutha: tidak ada bilah atas dan
 * tidak ada menu bawah (lihat `app-shell.tsx`). Yang ada hanya kepala ruang
 * obrolan — tombol kembali, identitas Soul Arbiter, dan jalan ringkas ke
 * cek suasana hati, kotak surat, rentetan hari, dan pengaturan supaya tidak
 * ada pintu yang hilang — lalu percakapan yang memakai seluruh sisa layar.
 *
 * Di desktop ruangannya memakai lebar yang layak (maks 1120px) supaya
 * sisi kanan-kiri tidak kosong mendominasi, tapi baris teks tetap nyaman
 * dan tidak membentang selebar monitor ultrawide; di ponsel ia memenuhi
 * layar persis seperti aplikasi obrolan.
 */
export function SusunanPendamping({ riwayat }: { riwayat?: ChatLog[] }) {
  const [cekTerbuka, setCekTerbuka] = useState(false);
  const me = useMe();

  // Khusus Android: tombol kembali menutup lembar cek suasana hati dulu
  // (diteruskan sebagai Escape oleh penangan tombol kembali), bukan
  // langsung keluar dari Pendamping. Di browser tidak ada yang berubah.
  useEffect(() => {
    if (!NATIVE || !cekTerbuka) return;
    const tutup = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCekTerbuka(false);
    };
    document.addEventListener("keydown", tutup);
    return () => document.removeEventListener("keydown", tutup);
  }, [cekTerbuka]);
  const belumDibaca = me.data.mail_belum_dibaca ?? 0;

  return (
    <main className="relative h-dvh overflow-hidden">
      {/* Sentuhan latar sangat halus di sisi ruangan desktop: cahaya indigo
          samar, tanpa glow/neon, tidak mengganggu fokus percakapan. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
        <div className="absolute top-[-20%] left-[-10%] h-[55vh] w-[38vw] rounded-full bg-arcana/10 blur-3xl" />
        <div className="absolute right-[-12%] bottom-[-25%] h-[55vh] w-[38vw] rounded-full bg-aurum-lembut/[.06] blur-3xl" />
      </div>
      <div className="relative mx-auto flex h-dvh w-full max-w-[1120px] flex-col transition-[max-width] duration-300 ease-out">
      {/* Kepala ruang obrolan. */}
      <header
        data-tour="pendamping-mode"
        className="flex shrink-0 items-center gap-1 border-b sm:gap-2 border-line/60 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-4 lg:px-8"
      >
        <Link
          href="/dashboard"
          prefetch={PREFETCH_NAV}
          aria-label="Kembali ke Dasbor"
          className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-mist sm:w-11 transition hover:bg-white/5 hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>

        <span
          aria-hidden
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border sm:h-10 sm:w-10 border-aurum-lembut/30 bg-aurum-lembut/10 text-aurum-lembut"
        >
          <Sparkles className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[15px] font-semibold text-white">{NAMA_PENDAMPING}</p>
          <p className="truncate text-xs text-mist">Untuk strategi dan perasaan</p>
        </div>

        <span
          title={`Rentetan hari: ${me.data.streak}`}
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-full border border-streak/40 bg-streak/10 px-2.5 text-xs font-semibold text-streak min-[400px]:inline-flex"
        >
          <Flame className="h-3.5 w-3.5" aria-hidden />
          {me.data.streak}
        </span>

        <button
          type="button"
          data-tour="pendamping-cek"
          aria-label="Cek suasana hati"
          aria-expanded={cekTerbuka}
          onClick={() => setCekTerbuka(true)}
          className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-mist sm:w-11 transition hover:bg-white/5 hover:text-white"
        >
          <HeartHandshake className="h-5 w-5" aria-hidden />
        </button>

        <Link
          href="/mail"
          prefetch={PREFETCH_NAV}
          aria-label={belumDibaca > 0 ? `Kotak surat, ${belumDibaca} belum dibaca` : "Kotak surat"}
          className="relative hidden h-11 w-11 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/5 hover:text-white min-[400px]:grid"
        >
          <Mail className="h-5 w-5" aria-hidden />
          {belumDibaca > 0 ? (
            <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-arcana-kuat px-1 text-[10px] font-bold text-white">
              {belumDibaca > 9 ? "9+" : belumDibaca}
            </span>
          ) : null}
        </Link>

        <Link
          href="/settings"
          prefetch={PREFETCH_NAV}
          aria-label="Pengaturan"
          className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-mist sm:w-11 transition hover:bg-white/5 hover:text-white"
        >
          <Settings className="h-5 w-5" aria-hidden />
        </Link>
      </header>

      <CompanionChat initial={riwayat} />

      {/* Cek suasana hati sebagai lembar melayang di atas ruangan, bukan
          kartu yang berebut tinggi layar dengan percakapan. */}
      <AnimatePresence>
        {cekTerbuka ? (
          <div key="cek-lapisan" className="fixed inset-0 z-[70]">
            <motion.div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCekTerbuka(false)}
              aria-hidden
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Cek suasana hati"
              className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-h-[85dvh] w-auto max-w-lg overflow-y-auto sm:inset-x-4"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCekTerbuka(false)}
                  aria-label="Tutup cek suasana hati"
                  className="absolute top-3 right-3 z-10 grid h-9 w-9 place-items-center rounded-full text-mist transition hover:bg-white/5 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
                <MentalCheck />
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
      </div>
    </main>
  );
}
