"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { AdminDashboard, AdminPengajuan } from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { BarisPengajuan, pengajuanSaringKey } from "./antrean-pengajuan";
import { Baris, Kelompok, Kosong, Kotak } from "./bagian";

/** Tab "Ringkasan": antrean dulu, statistik pengguna, lalu aktivitas. */
export function RingkasanAdmin({
  data,
  keMisi,
}: {
  data: AdminDashboard;
  keMisi: () => void;
}) {
  const r = data.ringkasan;

  const { data: antrean } = useQuery({
    queryKey: pengajuanSaringKey("pending"),
    queryFn: () => api.adminDaftarPengajuan("pending"),
    staleTime: 30_000,
  });
  const menunggu: AdminPengajuan[] = antrean?.pengajuan ?? [];

  const statistik = [
    { label: "Total pengguna", nilai: r.total_pengguna, sub: `${formatNumber(r.sudah_perkenalan)} perkenalan` },
    { label: "Aktif 7 hari", nilai: r.aktif_7_hari, sub: `dari ${formatNumber(r.total_pengguna)}` },
    { label: "Daftar 7 hari", nilai: r.baru_7_hari, sub: "akun baru" },
    { label: "Rata-rata level", nilai: r.rata_level, sub: `${formatNumber(r.jumlah_admin)} admin` },
  ];

  const segmen = [
    { label: "Berjalan", nilai: r.misi_berjalan, warna: "bg-ilmu" },
    { label: "Menunggu klaim", nilai: r.misi_selesai, warna: "bg-arcana-kuat" },
    { label: "Diklaim", nilai: r.misi_diklaim, warna: "bg-karma" },
    { label: "Terlewat", nilai: r.misi_terlewat, warna: "bg-bahaya" },
  ];
  const jumlahSegmen = segmen.reduce((n, s) => n + s.nilai, 0) || 1;

  const aktivitas = [
    { label: "Laporan harian", nilai: r.total_laporan },
    { label: "Tarot dibuka", nilai: r.tarot_dibuka },
    { label: "Ganti nama", nilai: r.ganti_nama },
    { label: "Surat belum dibaca", nilai: r.surat_belum_dibaca },
  ];

  return (
    <div className="space-y-6">
      <Kelompok
        judul="Perlu tindakan"
        aksi={
          menunggu.length > 0 ? (
            <button
              type="button"
              onClick={keMisi}
              className="min-h-11 font-semibold text-arcana underline-offset-4 hover:underline"
            >
              Buka antrean ({menunggu.length})
            </button>
          ) : null
        }
      >
        <Kotak className="divide-y divide-line">
          {menunggu.length === 0 ? (
            <Kosong>Antrean bersih.</Kosong>
          ) : (
            menunggu.slice(0, 3).map((p) => <BarisPengajuan key={p.id} p={p} />)
          )}
        </Kotak>
        {menunggu.length > 3 ? (
          <p className="mt-2 text-xs text-mist">{menunggu.length - 3} lagi di tab Misi spesial.</p>
        ) : null}
      </Kelompok>

      <Kelompok judul="Statistik pengguna">
        <Kotak className="grid grid-cols-2 divide-x divide-line lg:grid-cols-4">
          {statistik.map((s, i) => (
            <div
              key={s.label}
              className={`px-4 py-4 sm:px-5 ${i >= 2 ? "border-t border-line lg:border-t-0" : ""} ${i === 2 ? "border-l-0 lg:border-l" : ""}`}
            >
              <p className="text-[11px] text-mist">{s.label}</p>
              <p className="mt-1 text-3xl leading-none font-bold text-white tabular-nums">
                {formatNumber(s.nilai)}
              </p>
              <p className="mt-1.5 text-[11px] text-mist tabular-nums">{s.sub}</p>
            </div>
          ))}
        </Kotak>
      </Kelompok>

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <Kelompok judul="Perjalanan misi">
          <Kotak className="p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs text-mist">Total misi</p>
              <p className="text-2xl leading-none font-bold text-white tabular-nums">
                {formatNumber(r.total_misi)}
              </p>
            </div>
            <div className="mt-3 flex h-1 w-full overflow-hidden rounded-full bg-void2" aria-hidden="true">
              {segmen.map((s) =>
                s.nilai > 0 ? (
                  <span
                    key={s.label}
                    style={{ width: `${(s.nilai / jumlahSegmen) * 100}%` }}
                    className={s.warna}
                  />
                ) : null,
              )}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
              {segmen.map((s) => (
                <div key={s.label}>
                  <dt className="flex items-center gap-1.5 text-[11px] text-mist">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${s.warna}`} />
                    {s.label}
                  </dt>
                  <dd className="mt-0.5 text-lg leading-none font-bold text-white tabular-nums">
                    {formatNumber(s.nilai)}
                  </dd>
                </div>
              ))}
            </dl>
          </Kotak>
        </Kelompok>

        <Kelompok judul="Aktivitas">
          <Kotak className="divide-y divide-line">
            {aktivitas.map((a) => (
              <Baris key={a.label} className="flex items-baseline justify-between gap-4 py-3">
                <span className="text-sm text-mist">{a.label}</span>
                <span className="text-base font-bold text-white tabular-nums">
                  {formatNumber(a.nilai)}
                </span>
              </Baris>
            ))}
          </Kotak>
        </Kelompok>
      </div>
    </div>
  );
}
