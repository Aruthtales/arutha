"use client";

import { useQuery } from "@tanstack/react-query";
import { History, LayoutDashboard, Megaphone, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api-client";
import type { AdminDashboard } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";
import { AdminBroadcast } from "./admin-broadcast";
import { KelolaMisi } from "./kelola-misi";
import { KelolaPengguna } from "./kelola-pengguna";
import { RingkasanAdmin } from "./ringkasan-admin";
import { RiwayatAdmin } from "./riwayat-admin";

export const adminKey = ["admin-ringkasan"] as const;

/**
 * Bagian konsol admin.
 *
 * Dibagi jadi tab, bukan satu halaman panjang, karena pekerjaan admin berbeda
 * jenis: melihat keadaan, mengurus satu akun, mengurus misi, menelusuri jejak,
 * dan menyiarkan surat. Menggabungkan semuanya jadi satu gulungan membuat
 * tombol berbahaya (hapus akun) hanya satu gulir dari tombol sehari-hari.
 */
const TAB = [
  { id: "ringkasan", label: "Ringkasan", ikon: LayoutDashboard },
  { id: "pengguna", label: "Pengguna", ikon: Users },
  { id: "misi", label: "Misi spesial", ikon: Sparkles },
  { id: "riwayat", label: "Riwayat", ikon: History },
  { id: "siaran", label: "Siaran", ikon: Megaphone },
] as const;

type TabId = (typeof TAB)[number]["id"];

/**
 * Konsol admin.
 *
 * Hanya pemegang role admin yang bisa membukanya, dan server tetap memeriksa
 * role-nya sendiri lewat `middleware.RequireAdmin` di setiap jalur `/admin` —
 * menyembunyikan menu bukan pengamanan.
 */
export function AdminDashboardView({ initial }: { initial?: AdminDashboard | null }) {
  const [tab, setTab] = useState<TabId>("ringkasan");

  const { data } = useQuery({
    queryKey: adminKey,
    queryFn: api.adminRingkasan,
    initialData: initial ?? undefined,
    staleTime: 60_000,
  });

  if (!data) {
    return (
      <div className="panel p-6 text-sm text-mist">
        Ringkasan admin belum bisa dimuat. Periksa koneksi lalu muat ulang halaman.
      </div>
    );
  }

  const r = data.ringkasan;

  return (
    <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className="lg:sticky lg:top-24">
        <header className="anim-rise flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] backdrop-blur-xl">
            <ShieldCheck className="h-5 w-5 text-arcana" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl leading-tight font-bold text-white">Konsol admin</h1>
            <p className="text-xs text-mist tabular-nums">
              {formatNumber(r.total_pengguna)} pengguna
              {r.menunggu_tinjauan > 0 ? (
                <span className="font-semibold text-arcana">
                  {" · "}
                  {formatNumber(r.menunggu_tinjauan)} menunggu
                </span>
              ) : null}
            </p>
          </div>
        </header>

        <nav
          className="sticky top-16 z-30 -mx-4 mt-4 flex gap-1.5 overflow-x-auto border-y border-white/10 bg-void/70 px-4 py-2 backdrop-blur-xl [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:mt-5 lg:flex-col lg:overflow-visible lg:rounded-3xl lg:border lg:bg-white/[0.04] lg:p-2 [&::-webkit-scrollbar]:hidden"
          aria-label="Bagian konsol admin"
        >
          {TAB.map((t) => {
            const aktif = tab === t.id;
            const Ikon = t.ikon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap transition lg:w-full lg:rounded-2xl lg:px-3",
                  aktif
                    ? "bg-arcana/15 font-semibold text-white ring-1 ring-arcana/40"
                    : "text-mist hover:bg-white/[0.05] hover:text-white",
                )}
              >
                <Ikon className="h-4 w-4 shrink-0" aria-hidden />
                {t.label}
                {t.id === "misi" && r.menunggu_tinjauan > 0 ? (
                  <span className="ml-auto rounded-full border border-arcana/40 bg-arcana/10 px-1.5 text-[10px] font-semibold text-arcana tabular-nums">
                    {formatNumber(r.menunggu_tinjauan)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-5 min-w-0 lg:mt-0">
        {tab === "ringkasan" ? (
          <RingkasanAdmin data={data} keMisi={() => setTab("misi")} />
        ) : tab === "pengguna" ? (
          <KelolaPengguna />
        ) : tab === "misi" ? (
          <KelolaMisi />
        ) : tab === "riwayat" ? (
          <RiwayatAdmin />
        ) : (
          <AdminBroadcast />
        )}
      </div>
    </div>
  );
}
