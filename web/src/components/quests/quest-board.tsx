"use client";

import { ChevronDown } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useClaimQuest, useCompleteQuest, useLaporQuest, useQuests } from "@/hooks/use-quests";
import type { Quest, QuestType } from "@/lib/types";
import { QuestCard } from "./quest-card";
import { QuestRow } from "./quest-row";
import { Memuat } from "../ui/memuat";
import { CincinGeser } from "../ui/cincin-geser";

/**
 * Daftar misi, dipisah menurut apa yang perlu dilakukan pengguna:
 *
 * 1. **Perlu dikerjakan** — kartu misi aktif, lengkap dengan tombolnya.
 * 2. **Menunggu hadiah** — baris ringkas + tombol klaim.
 * 3. **Riwayat** — baris ringkas misi yang sudah diklaim atau terlewat.
 *
 * Pemisahan ini menggantikan satu grid yang mencampur semuanya: dulu misi yang
 * sudah selesai tetap memakai kartu penuh, dan formulir bukti di dalam satu
 * kartu ikut memanjangkan seluruh baris grid sehingga muncul ruang kosong besar.
 *
 * Urutan di dalam setiap kelompok tetap seperti yang dikirim server; yang
 * berubah hanya pengelompokannya.
 */
export function QuestBoard({
  initial,
  limit,
  filter = "all",
  layout = "grid",
  sembunyikanKosong = false,
}: {
  initial?: Quest[];
  /** Jumlah kartu paling banyak yang ditampilkan (tanpa batas bila kosong). */
  limit?: number;
  filter?: QuestType | "all";
  /**
   * Sembunyikan panel "tidak ada misi" — dipakai halaman Misi bila bagian lain
   * (misi spesial dari admin) sudah menjelaskan keadaan tab ini, supaya dua
   * pesan kosong tidak bertabrakan.
   */
  sembunyikanKosong?: boolean;
  /**
   * `grid`  — misi aktif tampil sebagai kartu berjajar (halaman Misi).
   * `cincin` — misi aktif tampil pada **cincin yang bisa diputar** (dashboard):
   *            kartu depan tampil penuh, kartu di kiri-kanannya turun, mengecil,
   *            dan meredup mengikuti jarak sudutnya. Bukan grid seragam, jadi
   *            tetap patuh pada PRD §16.1, dan pengguna melihat misinya satu
   *            per satu alih-alih seluruhnya sekaligus.
   *
   * Bentuk `rows` dan `rail` sudah dihapus: `rows` tidak dipakai halaman mana
   * pun, dan `rail` digantikan cincin atas permintaan pemilik produk.
   */
  layout?: "grid" | "cincin";
}) {
  const { data } = useQuests(initial);
  const complete = useCompleteQuest();
  const lapor = useLaporQuest();
  const claim = useClaimQuest();
  const [riwayatTerbuka, setRiwayatTerbuka] = useState(false);
  const idRiwayat = useId();

  const { aktif, menunggu, riwayat } = useMemo(() => {
    const list = (data ?? []).filter((q) => filter === "all" || q.type === filter);
    const batas = limit ?? Number.POSITIVE_INFINITY;

    // Anggaran tampilan dibagi berurutan: misi yang perlu dikerjakan dulu,
    // lalu yang menunggu hadiah, sisanya riwayat.
    const aktif = list.filter((q) => q.status === "active").slice(0, batas);
    const sisaAktif = Math.max(0, batas - aktif.length);
    const menunggu = list.filter((q) => q.status === "completed").slice(0, sisaAktif);
    const sisaMenunggu = Math.max(0, sisaAktif - menunggu.length);
    // Riwayat mencakup misi terlewat harian juga, tetapi tampilannya dilipat
    // (lihat di bawah) dan tidak ikut angka tab — jadi tidak lagi memenuhi
    // halaman seperti kartu aktif.
    const riwayat = list
      .filter((q) => q.status === "claimed" || q.status === "expired")
      .slice(0, sisaMenunggu);

    return { aktif, menunggu, riwayat };
  }, [data, filter, limit]);

  if (!data) return <Memuat label="Menyiapkan misimu…" />;

  const jumlahKelompok = [aktif, menunggu, riwayat].filter((g) => g.length > 0).length;

  if (jumlahKelompok === 0) {
    if (sembunyikanKosong) return null;
    return (
      <div className="panel px-6 py-10 text-center">
        <p className="text-sm font-semibold text-white">
          {filter === "all" ? "Belum ada misi untukmu" : "Tidak ada misi jenis ini"}
        </p>
        <p className="mt-1 text-sm text-mist">
          {filter === "all"
            ? "Misi baru akan segera dibuat. Selesaikan misi yang ada untuk membuka tantangan berikutnya."
            : "Coba pilih saringan “Semua” untuk melihat seluruh misimu."}
        </p>
      </div>
    );
  }

  // Judul kelompok hanya perlu muncul kalau isinya memang lebih dari satu macam.
  const judul = (teks: string) =>
    jumlahKelompok > 1 ? (
      <h3 className="text-[11px] font-semibold tracking-wider text-mist uppercase">{teks}</h3>
    ) : null;

  // Satu kartu misi aktif. Yang berbeda antara kedua tata letak hanya bentuk
  // kartunya dan pembungkusnya — bukan isi maupun aksinya.
  //
  // Kisi di halaman Misi sengaja TANPA `items-start`: kartu dalam satu baris
  // dibuat sama tinggi supaya tombolnya sejajar di dasar kartu. Tombolnya
  // sendiri menempel ke dasar kartu (`mt-auto`), jadi rongga yang tersisa tidak
  // terbaca sebagai kekosongan.
  const kartuAktif = (quest: Quest, index: number) => (
    <QuestCard
      key={quest.id}
      quest={quest}
      tour={index === 0 ? "misi-daftar" : undefined}
      onComplete={(id, proof, proofImageUrl) =>
        complete.mutateAsync({ id, proof, proofImageUrl })
      }
      onReport={(id, proof, proofImageUrl) => lapor.mutateAsync({ id, proof, proofImageUrl })}
      completing={complete.isPending && complete.variables?.id === quest.id}
    />
  );

  return (
    <div className="space-y-5">
      {aktif.length > 0 ? (
        <section className="space-y-3">
          {judul("Perlu dikerjakan")}
          {layout === "cincin" ? (
            <CincinGeser label="Misi yang perlu dikerjakan">{aktif.map(kartuAktif)}</CincinGeser>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {aktif.map(kartuAktif)}
            </div>
          )}
        </section>
      ) : null}

      {menunggu.length > 0 ? (
        <section className="space-y-3">
          {judul("Menunggu hadiah")}
          <ul className="panel px-4">
            {menunggu.map((quest) => (
              <QuestRow
                key={quest.id}
                quest={quest}
                onClaim={claim.mutate}
                claiming={claim.isPending && claim.variables === quest.id}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {riwayat.length > 0 ? (
        <section className="space-y-3">
          {/* Riwayat dilipat secara bawaan: misi yang sudah berlalu tidak
              boleh memenuhi halaman atau terbaca sebagai pekerjaan menunggu.
              Isinya tetap utuh sekali ketuk, target sentuhnya 44px. */}
          <button
            type="button"
            aria-expanded={riwayatTerbuka}
            aria-controls={idRiwayat}
            onClick={() => setRiwayatTerbuka((v) => !v)}
            className="flex min-h-11 w-full items-center gap-2 text-left text-[11px] font-semibold tracking-wider text-mist uppercase transition hover:text-white"
          >
            Riwayat
            <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] font-bold tracking-normal text-mist normal-case">
              {riwayat.length}
            </span>
            <ChevronDown
              aria-hidden
              className={`ml-auto h-4 w-4 transition-transform ${riwayatTerbuka ? "rotate-180" : ""}`}
            />
          </button>
          {riwayatTerbuka ? (
            <ul id={idRiwayat} className="panel px-4">
              {riwayat.map((quest) => (
                <QuestRow key={quest.id} quest={quest} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
