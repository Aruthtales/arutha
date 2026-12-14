"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, ImagePlus, Lock, Send, X, XCircle } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { useMe } from "@/hooks/use-me";
import { api, ApiError } from "@/lib/api-client";
import {
  DIMENSION_LABEL,
  KEWAJIBAN_FOTO,
  normalisasiKewajibanFoto,
  type MisiSpesialPengguna,
} from "@/lib/types";
import { formatNumber } from "@/lib/utils";
import { useToast } from "../toast";
import { Button } from "../ui/button";

export const misiSpesialKey = ["misi-spesial"] as const;

/** Daftar misi spesial aktif — satu kueri dipakai tab Spesial dan angkanya. */
export function useMisiSpesial() {
  return useQuery({
    queryKey: misiSpesialKey,
    queryFn: api.misiSpesialSaya,
    staleTime: 30_000,
  });
}

/**
 * Apakah misi ini terkunci untuk pengguna berlevel `levelPengguna`.
 *
 * Penanda eksplisit dari server (`terkunci` / `memenuhi_level`) menang bila
 * ada; selain itu keadaannya diturunkan dari `min_level` — jadi antarmuka
 * tetap benar selama server mengirim semua misi aktif beserta syaratnya.
 */
export function misiSpesialTerkunci(m: MisiSpesialPengguna, levelPengguna: number): boolean {
  if (typeof m.terkunci === "boolean") return m.terkunci;
  if (typeof m.memenuhi_level === "boolean") return !m.memenuhi_level;
  const level = m.level_pengguna ?? levelPengguna;
  return level < m.min_level;
}

/** Misi spesial yang masih perlu dikerjakan (termasuk yang masih terkunci). */
export function misiSpesialPerluDikerjakan(m: MisiSpesialPengguna): boolean {
  return m.aktif !== false && (m.status_pengajuan === "" || m.status_pengajuan === "rejected");
}

const TONE: Record<string, string> = {
  approved: "border-karma/40 bg-karma/10 text-karma",
  rejected: "border-bahaya/40 bg-bahaya/10 text-bahaya",
  pending: "border-arcana/40 bg-arcana/10 text-arcana",
};

/**
 * Misi spesial buatan admin.
 *
 * Bedanya dengan misi lain: penyelesaiannya TIDAK dinilai AI dan tidak
 * disetujui otomatis. Bukti yang kamu kirim masuk ke antrean tinjauan, admin
 * yang memutuskan, dan XP baru masuk sesudah admin menyetujui. Karena itu
 * halaman ini tidak menjanjikan "selesai otomatis" — yang dijanjikan hanya
 * "menunggu persetujuan admin".
 *
 * Misi aktif yang syarat levelnya belum terpenuhi tetap ditampilkan dalam
 * keadaan terkunci (keterangan syarat + tombol nonaktif), bukan disembunyikan:
 * pengguna berhak tahu misi itu ada dan apa yang harus dicapai untuk membukanya.
 *
 * `tampilkanKosong` dipakai tab Spesial, yang harus menjelaskan keadaan kosong
 * (memuat / gagal / memang belum ada misi) alih-alih tampil blank. Di tab
 * Semua bagian ini menyembunyikan dirinya bila tidak ada misi spesial.
 */
export function MisiSpesialPengguna({
  tampilkanKosong = false,
}: {
  tampilkanKosong?: boolean;
}) {
  const { data, isLoading, isError } = useMisiSpesial();
  const { data: me } = useMe();

  const misi = (data?.misi ?? []).filter((m) => m.aktif !== false);
  if (misi.length === 0) {
    if (!tampilkanKosong) return null;
    return (
      <div className="panel px-6 py-10 text-center">
        <p className="text-sm font-semibold text-white">
          {isLoading
            ? "Memuat misi spesial…"
            : isError
              ? "Misi spesial belum bisa dimuat"
              : "Belum ada misi spesial"}
        </p>
        <p className="mt-1 text-sm text-mist">
          {isLoading
            ? "Sebentar, daftar misi dari admin sedang diambil."
            : isError
              ? "Periksa koneksi lalu muat ulang halaman."
              : "Misi khusus dari admin akan muncul di sini begitu diterbitkan."}
        </p>
      </div>
    );
  }

  return (
    <section className="panel overflow-hidden">
      <header className="px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold text-white">Misi spesial dari admin</h2>
        <p className="mt-1 text-xs leading-relaxed text-mist">
          Misi ini dibuat langsung oleh admin, dan buktinya juga diperiksa admin — bukan AI dan
          tidak disetujui otomatis. XP baru masuk setelah admin menyetujui buktimu, jadi kirim
          bukti sejelas mungkin supaya tinjauannya cepat.
        </p>
      </header>

      <ul className="divide-y divide-line border-t border-line">
        {misi.map((m) => (
          <li key={m.id}>
            <BarisMisiSpesial m={m} levelPengguna={me?.level ?? 1} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BarisMisiSpesial({
  m,
  levelPengguna,
}: {
  m: MisiSpesialPengguna;
  levelPengguna: number;
}) {
  const queryClient = useQueryClient();
  const push = useToast((s) => s.push);
  const [bukti, setBukti] = useState("");
  const [gambar, setGambar] = useState<File | null>(null);
  const idGambar = useId();

  // Kewajiban foto ditentukan admin per misi dan ditegakkan server;
  // antarmuka mencerminkannya: wajib = tombol kirim mati sampai foto
  // dilampirkan, tidak_perlu = unggahan disembunyikan, opsional = tampil
  // sebagai pilihan. Keputusan akhir tetap persetujuan admin.
  const kewajibanFoto = normalisasiKewajibanFoto(m.kewajiban_foto);
  const labelFoto =
    KEWAJIBAN_FOTO.find((k) => k.nilai === kewajibanFoto)?.labelPengguna ??
    "bukti foto opsional";
  const fotoKurang = kewajibanFoto === "wajib" && !gambar;

  const pratinjau = useMemo(() => (gambar ? URL.createObjectURL(gambar) : null), [gambar]);
  useEffect(() => {
    return () => {
      if (pratinjau) URL.revokeObjectURL(pratinjau);
    };
  }, [pratinjau]);

  const kirim = useMutation({
    mutationFn: async () => {
      let alamatFoto = "";
      if (kewajibanFoto !== "tidak_perlu" && gambar) {
        alamatFoto = (await api.unggahGambar(gambar)).url;
      }
      return api.ajukanMisiSpesial(m.id, bukti.trim(), alamatFoto);
    },
    onSuccess: () => {
      setBukti("");
      setGambar(null);
      queryClient.invalidateQueries({ queryKey: misiSpesialKey });
      push({
        kind: "success",
        title: "Pengajuan terkirim",
        desc: "Menunggu persetujuan admin. XP baru masuk setelah disetujui; hasilnya muncul di sini.",
      });
    },
    onError: (error) =>
      push({
        kind: "error",
        title: "Gagal mengirim pengajuan",
        desc: error instanceof ApiError ? error.message : "Periksa koneksi lalu coba lagi.",
      }),
  });

  const status = m.status_pengajuan;
  const menunggu = status === "pending";
  // Terkunci hanya mengunci pengiriman bukti baru. Pengajuan yang sudah masuk
  // (menunggu/disetujui/ditolak) tetap ditampilkan apa adanya — status itu
  // tidak boleh tertutup keterangan level.
  const terkunci = misiSpesialTerkunci(m, levelPengguna);
  const levelSaya = m.level_pengguna ?? levelPengguna;
  // Misi yang sudah disetujui sudah dibayar hadiahnya — tidak ada lagi yang
  // perlu diajukan. Yang ditolak justru boleh mencoba lagi dengan bukti lebih
  // baik, karena indeks unik di server hanya mengunci satu pengajuan `pending`.
  const bolehKirim = !terkunci && (status === "" || status === "rejected");

  return (
    <div className="space-y-3 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <p className="text-sm font-semibold text-white">{m.judul}</p>
        <p className="text-xs text-mist">
          {formatNumber(m.xp_reward)} XP
          {m.dimension
            ? ` · ${DIMENSION_LABEL[m.dimension as keyof typeof DIMENSION_LABEL] ?? m.dimension}`
            : ""}
          {m.min_level > 1 ? ` · syarat minimal Lv ${m.min_level}` : ""} · {labelFoto}
        </p>

        <span className="ml-auto inline-flex shrink-0 flex-wrap items-center gap-1.5">
          {terkunci && !menunggu && status !== "approved" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-mist">
              <Lock className="h-3 w-3" aria-hidden />
              terkunci · butuh Lv {m.min_level}
            </span>
          ) : null}
          {status ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${TONE[status] ?? "border-line text-mist"}`}
            >
              {menunggu ? <Clock className="h-3 w-3" /> : null}
              {status === "approved" ? <CheckCircle2 className="h-3 w-3" /> : null}
              {status === "rejected" ? <XCircle className="h-3 w-3" /> : null}
              {menunggu
                ? "menunggu persetujuan admin"
                : status === "approved"
                  ? "disetujui admin"
                  : "ditolak admin"}
            </span>
          ) : null}
        </span>
      </div>

      {m.deskripsi ? (
        <p className="text-xs leading-relaxed whitespace-pre-wrap text-mist">{m.deskripsi}</p>
      ) : null}

      {m.catatan_admin ? (
        <p className="border-l-2 border-line pl-3 text-xs leading-relaxed text-mist">
          <span className="font-semibold text-white">Catatan admin:</span> {m.catatan_admin}
        </p>
      ) : null}

      {menunggu ? (
        <p className="text-[11px] leading-relaxed text-mist">
          Bukti kamu sudah masuk dan sedang menunggu persetujuan admin — belum dinilai AI dan
          tidak disetujui otomatis. {formatNumber(m.xp_reward)} XP baru masuk ke akunmu setelah
          admin menyetujuinya.
        </p>
      ) : null}

      {status === "approved" ? (
        <p className="text-[11px] text-mist">
          Admin sudah menyetujui bukti kamu — misi ini selesai dan hadiahnya sudah masuk ke
          akunmu.
        </p>
      ) : null}

      {terkunci && !menunggu && status !== "approved" ? (
        <div className="space-y-2">
          <p className="text-[11px] leading-relaxed text-mist">
            Syarat level belum terpenuhi: kamu sekarang Lv {levelSaya}, misi ini butuh minimal
            Lv {m.min_level}. Naik level dulu untuk membuka pengiriman bukti — misinya tetap
            tampil di sini supaya kamu tahu targetnya.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="h-11 w-full sm:w-auto"
            disabled
            aria-disabled="true"
            title={`Butuh minimal Lv ${m.min_level}`}
          >
            <Lock className="h-4 w-4" aria-hidden />
            Terkunci — butuh Lv {m.min_level}
          </Button>
        </div>
      ) : null}

      {bolehKirim ? (
        <div className="space-y-2">
          {status === "rejected" ? (
            <p className="text-[11px] text-mist">
              Kamu boleh mengirim ulang dengan bukti yang lebih jelas.
            </p>
          ) : null}
          <label className="block">
            <span className="mb-1.5 block text-xs text-mist">
              Bukti penyelesaian (minimal 10 huruf)
            </span>
            <textarea
              value={bukti}
              onChange={(e) => setBukti(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Ceritakan apa yang kamu kerjakan, kapan, dan bagaimana. Sebut angka bila ada."
              className="w-full resize-y rounded-xl border border-line bg-void2/70 px-3.5 py-2.5 text-sm leading-relaxed text-white placeholder:text-mist transition focus:border-arcana focus:outline-none focus:ring-2 focus:ring-arcana/30"
            />
          </label>

          {kewajibanFoto !== "tidak_perlu" ? (
            <div className="space-y-1.5">
              <span className="block text-xs text-mist">
                Foto bukti{" "}
                <span className={kewajibanFoto === "wajib" ? "font-semibold text-white" : ""}>
                  ({kewajibanFoto === "wajib" ? "wajib dilampirkan" : "opsional"})
                </span>
              </span>
              {pratinjau ? (
                <div className="flex items-center gap-3 rounded-xl border border-line bg-void2/50 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pratinjau}
                    alt="Pratinjau foto bukti"
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-lg object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-xs text-mist">
                    {gambar?.name}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-11 shrink-0"
                    aria-label="Hapus foto bukti"
                    disabled={kirim.isPending}
                    onClick={() => setGambar(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <label
                  htmlFor={idGambar}
                  className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-void2/40 px-3 py-2.5 text-center text-xs text-mist transition hover:border-arcana/50 hover:text-white"
                >
                  <ImagePlus className="h-4 w-4 shrink-0" aria-hidden />
                  {kewajibanFoto === "wajib"
                    ? "Lampirkan foto bukti (wajib)"
                    : "Lampirkan foto bukti (opsional)"}
                  <span className="hidden sm:inline">— JPG, PNG, atau WebP, otomatis dikompres</span>
                </label>
              )}
              <input
                id={idGambar}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const berkas = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  if (!berkas) return;
                  if (berkas.size > 25 * 1024 * 1024) {
                    push({
                      kind: "error",
                      title: "Foto terlalu besar",
                      desc: "Gambar terlalu besar untuk dikompres di perangkat ini. Coba foto lain.",
                    });
                    return;
                  }
                  setGambar(berkas);
                }}
              />
              {fotoKurang ? (
                <p className="text-[11px] leading-relaxed text-mist">
                  Misi ini mewajibkan bukti foto — lampirkan fotonya dulu, baru tombol kirim
                  aktif. Pengajuan tetap diputus admin, bukan AI.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-mist">
              Misi ini tidak memerlukan bukti foto — cukup ceritakan buktinya di atas, lalu
              admin yang memeriksa dan menyetujuinya.
            </p>
          )}

          <Button
            size="sm"
            className="h-11 w-full sm:w-auto"
            loading={kirim.isPending}
            disabled={bukti.trim().length < 10 || fotoKurang}
            onClick={() => kirim.mutate()}
          >
            <Send className="h-4 w-4" />
            Kirim bukti ke admin
          </Button>
        </div>
      ) : null}
    </div>
  );
}
