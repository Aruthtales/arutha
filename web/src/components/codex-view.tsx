"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gem,
  Layers,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trophy,
  X,
} from "lucide-react";
import { useCodex } from "@/hooks/use-codex";
import { useKurangGerak } from "@/hooks/use-kurang-gerak";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import {
  DIMENSION_LABEL,
  type Codex,
  type Dimension,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Codex Arutha — ensiklopedia yang padat di ponsel.
 *
 * Arah tampilannya disetujui Zennn dari preview Codex HP (2026-12-13):
 * pengguna ponsel harus langsung melihat banyak informasi tanpa scroll
 * panjang, karena kebanyakan orang malas membaca. Karena itu:
 *
 * - Kategori tampil sebagai chip yang selalu terlihat dan menempel di bawah
 *   pencarian, bukan tersembunyi di dalam sheet filter.
 * - Strip "Punyamu" menaruh arketipe, rasi, dan bakat pengguna di paling
 *   atas — itu yang paling sering dicari orang saat membuka Codex.
 * - Koleksi (bakat, tarot, zodiak, arketipe, pencapaian) berupa grid
 *   2 kolom kartu ringkas: ikon, nama, satu fakta kunci. Kalimat penjelasan
 *   pindah ke sheet detail saat kartu diketuk.
 * - Istilah dan aturan berupa akordeon baris ringkas.
 * - Pencarian mencari semua kategori sekaligus, hasilnya berkelompok.
 */

/** Daftar kategori utama di Codex Arutha. */
const BAGIAN = [
  { id: "archetypes", label: "Arketipe", icon: Compass, hint: "Tipe kepribadian yang memetakan pola pikirmu." },
  { id: "talents", label: "Bakat", icon: Sparkles, hint: "Bakat pasif pemberi bonus XP dan progres dimensi." },
  { id: "zodiacs", label: "Rasi Bintang", icon: Star, hint: "Bonus dimensi alami dari tanggal lahirmu." },
  { id: "tarot", label: "Kartu Tarot", icon: Layers, hint: "Major Arcana untuk renungan harian." },
  { id: "dimensions", label: "Lima Dimensi", icon: Gem, hint: "Lima pilar hidup yang dinilai di Arutha." },
  { id: "glosarium", label: "Istilah", icon: BookOpen, hint: "Kamus istilah dalam perjalanan RPG-mu." },
  { id: "rules", label: "Aturan", icon: ListChecks, hint: "Mekanik poin, streak, dan penalti dimensi." },
  { id: "achievements", label: "Pencapaian", icon: Trophy, hint: "Tonggak prestasi yang bisa kamu buka." },
] as const;

type BagianId = (typeof BAGIAN)[number]["id"];

/** Nama kelangkaan dalam bahasa Indonesia. */
const RARITY_LABEL: Record<string, string> = {
  common: "Umum",
  uncommon: "Agak langka",
  rare: "Langka",
  epic: "Epik",
  legendary: "Legendaris",
  mythic: "Mistis",
};

/** Palet warna kelangkaan, pastel redup mengikuti bahasa visual dalam. */
const RARITY_TONE: Record<string, string> = {
  common: "bg-white/10 text-mist ring-white/15",
  uncommon: "bg-ilmu/15 text-ilmu ring-ilmu/25",
  rare: "bg-arcana/15 text-arcana-lembut ring-arcana/30",
  epic: "bg-arcana/25 text-arcana-lembut ring-arcana/40",
  legendary: "bg-aurum/15 text-aurum ring-aurum/30",
  mythic: "bg-karma/15 text-karma ring-karma/30",
};

/** Arti syarat bonus bakat. */
const SYARAT: Record<string, string> = {
  ALWAYS: "setiap saat",
  MORNING: "pengerjaan pagi hari",
  NIGHT: "pengerjaan malam hari",
  STREAK_3: "rentetan aktif minimal 3 hari",
  STREAK_7: "rentetan aktif minimal 7 hari",
};

/**
 * Unsur zodiak dari server berbahasa Inggris (FIRE/EARTH/AIR/WATER).
 * Dipetakan ke bahasa Indonesia untuk tampilan dan subfilter — sebelumnya
 * subfilter membandingkan "api" dengan "FIRE" sehingga tidak pernah cocok.
 */
const UNSUR: Record<string, { id: string; label: string }> = {
  FIRE: { id: "api", label: "Api" },
  EARTH: { id: "tanah", label: "Tanah" },
  AIR: { id: "udara", label: "Udara" },
  WATER: { id: "air", label: "Air" },
};

const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Kelas warna pastel per dimensi. */
const WARNA_DIMENSI: Record<Dimension, { teks: string; bilah: string; cincin: string }> = {
  jiwa: { teks: "text-jiwa", bilah: "bg-jiwa", cincin: "ring-jiwa/30 bg-jiwa/10" },
  raga: { teks: "text-raga", bilah: "bg-raga", cincin: "ring-raga/30 bg-raga/10" },
  harta: { teks: "text-harta", bilah: "bg-harta", cincin: "ring-harta/30 bg-harta/10" },
  ilmu: { teks: "text-ilmu", bilah: "bg-ilmu", cincin: "ring-ilmu/30 bg-ilmu/10" },
  karma: { teks: "text-karma", bilah: "bg-karma", cincin: "ring-karma/30 bg-karma/10" },
};

/**
 * Satu entri Codex yang sudah dinormalkan dari bentuk data server yang
 * berbeda-beda per kategori, supaya grid, pencarian global, akordeon, dan
 * sheet detail semuanya memakai bentuk yang sama.
 */
type Entri = {
  /** Kunci unik lintas kategori, mis. "talents:c_karma_1". */
  kunci: string;
  bagian: BagianId;
  /** Nomor urut asli di kategorinya (1-based), untuk label "#05". */
  nomor: number;
  judul: string;
  subjudul?: string;
  /** Satu fakta kunci yang tampil di kartu ringkas. */
  fakta: string;
  tag?: { label: string; tone?: string };
  ikon: React.ReactNode;
  deskripsi?: string;
  arti?: string;
  contoh?: string;
  ekstra?: React.ReactNode;
  gambar?: string;
  /** Kunci subfilter entri ini (golongan/kelangkaan/unsur), bila ada. */
  sub?: string;
  /** Semua teks yang ikut dicari pencarian global, huruf kecil. */
  teksCari: string;
};

function nomorLabel(n: number) {
  return `#${String(n).padStart(2, "0")}`;
}

/** Normalisasi seluruh isi Codex menjadi entri per kategori. */
function bangunEntri(data: Codex): Record<BagianId, Entri[]> {
  const archetypes: Entri[] = data.archetypes.map((a, i) => {
    const match = a.title.match(/^([A-Z]{4})\s*\((.*?)\)$/);
    const kode = match ? match[1] : a.title;
    const julukan = match ? match[2] : "";
    return {
      kunci: `archetypes:${a.id}`,
      bagian: "archetypes",
      nomor: i + 1,
      judul: kode,
      subjudul: julukan || undefined,
      fakta: julukan || a.group,
      tag: { label: a.group, tone: RARITY_TONE.rare },
      ikon: <Compass className="h-5 w-5 text-arcana-lembut" aria-hidden />,
      deskripsi: a.desc,
      arti: a.arti,
      sub: a.group.toLowerCase(),
      teksCari: `${a.title} ${a.group} ${a.desc} ${a.arti}`.toLowerCase(),
    };
  });

  const talents: Entri[] = data.talents.map((t, i) => {
    const langka = t.rarity.toLowerCase();
    const labelRarity = RARITY_LABEL[langka] ?? t.rarity;
    return {
      kunci: `talents:${t.id}`,
      bagian: "talents",
      nomor: i + 1,
      judul: t.name,
      subjudul: `Tingkat ${labelRarity}`,
      fakta: t.desc,
      tag: { label: labelRarity, tone: RARITY_TONE[langka] },
      ikon: <Sparkles className="h-5 w-5 text-ilmu" aria-hidden />,
      deskripsi: t.desc,
      ekstra: (
        <div className="rounded-xl border border-line bg-void/50 p-3.5 text-xs text-mist">
          <span className="font-semibold text-white">Efek bonus:</span>{" "}
          {t.xpBoost
            ? `Bonus +${Math.round(t.xpBoost.value * 100)}% XP ${
                SYARAT[t.xpBoost.condition] ?? "saat kondisi tertentu terpenuhi"
              }.`
            : t.statBoost
              ? `Progres dimensi ${t.statBoost.stat} naik ${Math.round(t.statBoost.value * 100)}% lebih cepat.`
              : "Bonus mempercepat kenaikan dimensi terkait."}
        </div>
      ),
      sub: langka,
      teksCari: `${t.name} ${t.desc} ${t.rarity} ${labelRarity} bakat`.toLowerCase(),
    };
  });

  const zodiacs: Entri[] = data.zodiacs.map((z, i) => {
    const unsur = UNSUR[z.element.toUpperCase()] ?? { id: z.element.toLowerCase(), label: z.element };
    const rentang = `${z.startDay} ${BULAN[z.startMonth - 1]} – ${z.endDay} ${BULAN[z.endMonth - 1]}`;
    return {
      kunci: `zodiacs:${z.id}`,
      bagian: "zodiacs",
      nomor: i + 1,
      judul: z.name,
      subjudul: `Unsur ${unsur.label} · ${rentang}`,
      fakta: rentang,
      tag: {
        label: `+${Math.round(z.xpBoost * 100)}% ${DIMENSION_LABEL[z.dimension]}`,
        tone: RARITY_TONE.legendary,
      },
      ikon: (
        <span className="text-xl leading-none text-aurum" aria-hidden>
          {z.icon}
        </span>
      ),
      deskripsi: z.description,
      arti: z.arti,
      ekstra: (
        <div className="space-y-2 rounded-xl border border-line bg-void/50 p-3.5 text-xs text-mist">
          <p>
            <span className="font-semibold text-white">Buff alami:</span> {z.buff}
          </p>
          {z.rpgEffect ? (
            <p>
              <span className="font-semibold text-white">Efek RPG:</span> {z.rpgEffect}
            </p>
          ) : null}
        </div>
      ),
      sub: unsur.id,
      teksCari:
        `${z.name} ${unsur.label} ${z.element} ${z.description} ${z.arti} ${z.buff} ${DIMENSION_LABEL[z.dimension]}`.toLowerCase(),
    };
  });

  const tarot: Entri[] = data.tarot.map((k, i) => ({
    kunci: `tarot:${k.id}`,
    bagian: "tarot",
    nomor: i + 1,
    judul: k.name,
    subjudul: `Major Arcana ke-${i + 1} dari ${data.tarot.length}`,
    fakta: `Major Arcana ${nomorLabel(i + 1)}`,
    ikon: k.image ? (
      <Image
        src={k.image}
        alt=""
        width={30}
        height={44}
        className="h-11 w-[30px] rounded-[4px] object-cover ring-1 ring-white/15"
      />
    ) : (
      <Layers className="h-5 w-5 text-karma" aria-hidden />
    ),
    deskripsi: k.meaning,
    gambar: k.image,
    teksCari: `${k.name} ${k.meaning} tarot major arcana`.toLowerCase(),
  }));

  const dimensions: Entri[] = data.dimensions.map((e, i) => {
    const dim = (e.id ?? "").toLowerCase() as Dimension;
    const warna = WARNA_DIMENSI[dim];
    return {
      kunci: `dimensions:${e.id ?? i}`,
      bagian: "dimensions",
      nomor: i + 1,
      judul: e.title ?? e.name ?? "Dimensi",
      fakta: e.desc ?? "",
      ikon: <Gem className={cn("h-5 w-5", warna?.teks ?? "text-jiwa")} aria-hidden />,
      deskripsi: e.desc,
      arti: e.arti,
      contoh: e.examples,
      teksCari: `${e.name ?? ""} ${e.title ?? ""} ${e.desc ?? ""} ${e.arti ?? ""} dimensi`.toLowerCase(),
    };
  });

  const glosarium: Entri[] = data.glosarium.map((e, i) => ({
    kunci: `glosarium:${e.id ?? e.title ?? i}`,
    bagian: "glosarium",
    nomor: i + 1,
    judul: e.title ?? e.name ?? "Istilah",
    fakta: e.desc ?? "",
    ikon: <BookOpen className="h-5 w-5 text-mist" aria-hidden />,
    deskripsi: e.desc,
    arti: e.arti,
    contoh: e.examples,
    teksCari: `${e.title ?? ""} ${e.name ?? ""} ${e.desc ?? ""} istilah`.toLowerCase(),
  }));

  const rules: Entri[] = data.rules.map((e, i) => ({
    kunci: `rules:${e.id ?? e.title ?? i}`,
    bagian: "rules",
    nomor: i + 1,
    judul: e.title ?? "Aturan",
    fakta: e.desc ?? "",
    ikon: <ListChecks className="h-5 w-5 text-raga" aria-hidden />,
    deskripsi: e.desc,
    arti: e.arti,
    contoh: e.examples,
    teksCari: `${e.title ?? ""} ${e.desc ?? ""} ${e.arti ?? ""} aturan`.toLowerCase(),
  }));

  const achievements: Entri[] = data.achievements.map((e, i) => {
    const langka = e.rarity?.toLowerCase();
    return {
      kunci: `achievements:${e.id ?? e.title ?? i}`,
      bagian: "achievements",
      nomor: i + 1,
      judul: e.title ?? "Pencapaian",
      subjudul: langka ? `Tingkat ${RARITY_LABEL[langka] ?? e.rarity}` : undefined,
      fakta: e.desc ?? "",
      tag: langka
        ? { label: RARITY_LABEL[langka] ?? e.rarity ?? "", tone: RARITY_TONE[langka] }
        : undefined,
      ikon: <Trophy className="h-5 w-5 text-aurum" aria-hidden />,
      deskripsi: e.desc,
      arti: e.arti,
      contoh: e.examples,
      teksCari: `${e.title ?? ""} ${e.desc ?? ""} ${e.arti ?? ""} pencapaian`.toLowerCase(),
    };
  });

  return { archetypes, talents, zodiacs, tarot, dimensions, glosarium, rules, achievements };
}

/** Pilihan subfilter per kategori; jumlahnya dihitung dari data asli. */
function opsiSubfilter(
  bagian: BagianId,
  entri: Entri[],
): { judul: string; opsi: { id: string; label: string }[] } | null {
  const hitung = (sub: string) => entri.filter((e) => e.sub === sub).length;
  if (bagian === "archetypes") {
    return {
      judul: "Golongan kepribadian",
      opsi: [
        { id: "all", label: `Semua (${entri.length})` },
        { id: "analysts", label: `Analysts (${hitung("analysts")})` },
        { id: "diplomats", label: `Diplomats (${hitung("diplomats")})` },
        { id: "sentinels", label: `Sentinels (${hitung("sentinels")})` },
        { id: "explorers", label: `Explorers (${hitung("explorers")})` },
      ],
    };
  }
  if (bagian === "talents") {
    const tingkat = ["common", "uncommon", "rare", "epic", "legendary", "mythic"].filter(
      (r) => hitung(r) > 0,
    );
    return {
      judul: "Tingkat kelangkaan",
      opsi: [
        { id: "all", label: `Semua (${entri.length})` },
        ...tingkat.map((r) => ({ id: r, label: `${RARITY_LABEL[r]} (${hitung(r)})` })),
      ],
    };
  }
  if (bagian === "zodiacs") {
    return {
      judul: "Unsur alam",
      opsi: [
        { id: "all", label: `Semua (${entri.length})` },
        { id: "api", label: `Api (${hitung("api")})` },
        { id: "tanah", label: `Tanah (${hitung("tanah")})` },
        { id: "udara", label: `Udara (${hitung("udara")})` },
        { id: "air", label: `Air (${hitung("air")})` },
      ],
    };
  }
  return null;
}

/**
 * Sheet filter: subfilter kategori aktif dan urutan. Pindah kategori tidak
 * lagi lewat sini — chip kategori selalu terlihat di halaman.
 */
function FilterSheet({
  buka,
  onClose,
  sub,
  subFilter,
  onPilihSubFilter,
  urutkan,
  onPilihUrutkan,
  onReset,
  totalItem,
}: {
  buka: boolean;
  onClose: () => void;
  sub: ReturnType<typeof opsiSubfilter>;
  subFilter: string;
  onPilihSubFilter: (sub: string) => void;
  urutkan: "default" | "az";
  onPilihUrutkan: (u: "default" | "az") => void;
  onReset: () => void;
  totalItem: number;
}) {
  const kurangGerak = useKurangGerak();

  useEffect(() => {
    if (!buka) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [buka, onClose]);

  return (
    <AnimatePresence>
      {buka ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-void/80 backdrop-blur-sm"
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Filter Codex"
            initial={kurangGerak ? { opacity: 0 } : { y: "100%", opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={kurangGerak ? { opacity: 0 } : { y: "100%", opacity: 0 }}
            transition={kurangGerak ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 32 }}
            className="relative z-10 flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-2xl"
          >
            <div className="flex shrink-0 justify-center pt-3 pb-1 sm:hidden" aria-hidden>
              <span className="h-1.5 w-12 rounded-full bg-white/20" />
            </div>
            <div className="flex shrink-0 items-center justify-between border-b border-line py-2 pr-2 pl-5">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="h-4 w-4 text-arcana-lembut" aria-hidden />
                <h2 className="text-base font-bold text-white">Filter Codex</h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-mist transition hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  autoFocus
                  aria-label="Tutup filter"
                  className="grid h-11 w-11 place-items-center rounded-full text-mist transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
            </div>

            <div className="space-y-5 overflow-y-auto p-5 text-sm">
              {sub ? (
                <div>
                  <h3 className="mb-2.5 text-xs font-bold tracking-wider text-mist uppercase">
                    {sub.judul}
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {sub.opsi.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onPilihSubFilter(s.id)}
                        aria-pressed={subFilter === s.id}
                        className={cn(
                          "min-h-11 rounded-lg px-3.5 text-xs font-semibold transition active:scale-95",
                          subFilter === s.id
                            ? "bg-arcana-kuat text-white shadow-sm ring-1 ring-white/20"
                            : "bg-white/5 text-mist hover:bg-white/10 hover:text-white",
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <h3 className="mb-2.5 text-xs font-bold tracking-wider text-mist uppercase">
                  Urutkan berdasarkan
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "default", label: "Bawaan (nomor)" },
                      { id: "az", label: "Alfabet (A–Z)" },
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onPilihUrutkan(u.id)}
                      aria-pressed={urutkan === u.id}
                      className={cn(
                        "flex min-h-11 items-center justify-between rounded-xl border px-3 text-xs font-semibold transition",
                        urutkan === u.id
                          ? "border-arcana bg-arcana/15 text-white ring-1 ring-arcana/40"
                          : "border-line bg-white/[0.02] text-mist hover:bg-white/5",
                      )}
                    >
                      <span>{u.label}</span>
                      {urutkan === u.id ? (
                        <Check className="h-4 w-4 text-arcana-lembut" aria-hidden />
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t border-line bg-surface/50 p-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 w-full rounded-xl bg-arcana-kuat text-sm font-bold text-white shadow-lg shadow-arcana/25 transition hover:bg-arcana2 active:scale-[0.98]"
              >
                Terapkan ({totalItem} entri)
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Kartu ringkas grid 2 kolom: ikon, nama, satu fakta kunci, satu tag.
 * Tanpa kalimat ringkasan — penjelasan lengkap ada di sheet detail.
 */
function KartuRingkas({ entri, onClick }: { entri: Entri; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${entri.judul}, ${entri.fakta}. Buka detail`}
      className="panel-soft group flex min-h-[92px] w-full items-center gap-2.5 p-2.5 text-left transition duration-150 hover:border-arcana/40 hover:bg-white/[0.03] active:scale-[0.985] sm:p-3"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/5 ring-1 ring-white/10 transition group-hover:ring-arcana/30">
        {entri.ikon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] font-semibold tracking-wider text-redup">
            {nomorLabel(entri.nomor)}
          </span>
          {entri.tag ? (
            <span
              className={cn(
                "truncate rounded-full px-1.5 py-px text-[9.5px] font-bold tracking-wide uppercase ring-1",
                entri.tag.tone ?? "bg-white/10 text-mist ring-white/15",
              )}
            >
              {entri.tag.label}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug font-bold text-white group-hover:text-arcana-lembut">
          {entri.judul}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-mist">{entri.fakta}</span>
      </span>
    </button>
  );
}

/** Baris akordeon untuk Istilah dan Aturan. */
function BarisAkordeon({
  entri,
  terbuka,
  onToggle,
}: {
  entri: Entri;
  terbuka: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="panel-soft overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={terbuka}
        className="flex min-h-11 w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-white/[0.03] active:scale-[0.995]"
      >
        <span className="font-mono text-[10px] font-semibold tracking-wider text-redup">
          {nomorLabel(entri.nomor)}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{entri.judul}</span>
        <ChevronDown
          className={cn("h-4 w-4 shrink-0 text-mist transition-transform", terbuka && "rotate-180")}
          aria-hidden
        />
      </button>
      {terbuka ? (
        <div className="space-y-2.5 border-t border-line px-3.5 py-3 text-[13px] leading-relaxed text-mist">
          {entri.deskripsi ? <p>{entri.deskripsi}</p> : null}
          {entri.arti ? (
            <p className="rounded-xl border border-arcana/25 bg-arcana/10 p-3 text-xs">
              <span className="font-bold text-arcana-lembut">Artinya untukmu: </span>
              {entri.arti}
            </p>
          ) : null}
          {entri.contoh ? (
            <p className="text-xs">
              <span className="font-semibold text-white">Contoh:</span> {entri.contoh}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Sheet detail entri, dengan tombol entri sebelum/sesudah di dalam daftar
 * yang sama (urutan sesuai tampilan/filter yang sedang aktif).
 */
function SheetDetail({
  daftar,
  indeks,
  onGeser,
  onClose,
}: {
  daftar: Entri[] | null;
  indeks: number;
  onGeser: (indeks: number) => void;
  onClose: () => void;
}) {
  const kurangGerak = useKurangGerak();
  const entri = daftar?.[indeks] ?? null;

  useEffect(() => {
    if (!entri) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && indeks > 0) onGeser(indeks - 1);
      if (e.key === "ArrowRight" && daftar && indeks < daftar.length - 1) onGeser(indeks + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entri, indeks, daftar, onGeser, onClose]);

  return (
    <AnimatePresence>
      {entri && daftar ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-void/80 backdrop-blur-sm"
            aria-hidden
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Detail ${entri.judul}`}
            initial={kurangGerak ? { opacity: 0 } : { y: "100%", opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={kurangGerak ? { opacity: 0 } : { y: "100%", opacity: 0 }}
            transition={kurangGerak ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 32 }}
            className="relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-2xl"
          >
            <div className="flex shrink-0 justify-center pt-3 pb-1 sm:hidden" aria-hidden>
              <span className="h-1.5 w-12 rounded-full bg-white/20" />
            </div>

            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line py-3 pr-2 pl-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                  {entri.ikon}
                </span>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-xs font-semibold text-redup">
                      {nomorLabel(entri.nomor)}
                    </span>
                    <h2 className="truncate text-base font-bold text-white sm:text-lg">
                      {entri.judul}
                    </h2>
                  </div>
                  {entri.subjudul ? (
                    <p className="truncate text-xs font-medium text-arcana-lembut">{entri.subjudul}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                autoFocus
                aria-label="Tutup detail"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-mist transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5 text-sm leading-relaxed text-mist">
              {entri.gambar ? (
                <div className="flex justify-center py-1">
                  <Image
                    src={entri.gambar}
                    alt={entri.judul}
                    width={130}
                    height={180}
                    className="rounded-xl shadow-lg ring-1 ring-white/15"
                  />
                </div>
              ) : null}

              {entri.tag ? (
                <div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-xs font-bold ring-1",
                      entri.tag.tone ?? "bg-white/10 text-mist ring-white/15",
                    )}
                  >
                    {entri.tag.label}
                  </span>
                </div>
              ) : null}

              {entri.deskripsi ? <p>{entri.deskripsi}</p> : null}

              {entri.arti ? (
                <div className="flex gap-2.5 rounded-2xl border border-arcana/25 bg-arcana/10 p-4 text-xs leading-relaxed text-white">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-arcana-lembut" aria-hidden />
                  <div>
                    <span className="block font-bold text-arcana-lembut">Artinya untukmu:</span>
                    <span className="mt-1 block text-mist">{entri.arti}</span>
                  </div>
                </div>
              ) : null}

              {entri.contoh ? (
                <div className="rounded-xl border border-line bg-void/50 p-3.5 text-xs text-mist">
                  <span className="font-semibold text-white">Contoh:</span> {entri.contoh}
                </div>
              ) : null}

              {entri.ekstra}
            </div>

            {/* Navigasi entri sebelum/sesudah tanpa kembali ke daftar. */}
            <div className="flex shrink-0 items-center gap-2 border-t border-line bg-surface/50 p-3">
              <button
                type="button"
                onClick={() => onGeser(indeks - 1)}
                disabled={indeks <= 0}
                aria-label="Entri sebelumnya"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Sebelumnya
              </button>
              <span className="shrink-0 px-1 font-mono text-xs text-mist" aria-live="polite">
                {indeks + 1}/{daftar.length}
              </span>
              <button
                type="button"
                onClick={() => onGeser(indeks + 1)}
                disabled={indeks >= daftar.length - 1}
                aria-label="Entri berikutnya"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Pembaca `?bagian=` dari alamat halaman untuk useSyncExternalStore.
 * Alamat tidak berubah tanpa navigasi (komponen ikut remount), jadi
 * langganannya kosong; snapshot server null supaya render server dan
 * hidrasi awal sama, lalu klien menyesuaikan setelah hidrasi.
 */
function langgananKosong() {
  return () => {};
}

function bacaBagianDariUrl(): string | null {
  return new URLSearchParams(window.location.search).get("bagian");
}

function bagianDariServer(): string | null {
  return null;
}

/** Tampilan utama Codex Arutha. */
export function CodexView({ initial, bagian }: { initial?: Codex | null; bagian?: string }) {
  const { data } = useCodex(initial);
  const me = useMe();
  const kurangGerak = useKurangGerak();
  // Bakat yang dimiliki pengguna, untuk strip "Punyamu". Kunci kueri sama
  // dengan halaman Karakter/Bakat supaya cache-nya berbagi.
  const bakatSaya = useQuery({
    queryKey: ["talents"],
    queryFn: () => api.talents(),
    staleTime: 30_000,
  });

  // Di Android tidak ada render server, jadi `?bagian=` dibaca dari alamat
  // halaman sebagai external store (bukan setState di dalam effect).
  const bagianUrl = useSyncExternalStore(langgananKosong, bacaBagianDariUrl, bagianDariServer);
  const [tabDipilih, setTab] = useState<BagianId | null>(null);
  const tab: BagianId =
    tabDipilih ?? BAGIAN.find((b) => b.id === (bagian ?? bagianUrl))?.id ?? "archetypes";
  const [subFilter, setSubFilter] = useState<string>("all");
  const [urutkan, setUrutkan] = useState<"default" | "az">("default");
  const [cari, setCari] = useState("");
  const [filterSheetBuka, setFilterSheetBuka] = useState(false);
  const [detail, setDetail] = useState<{ daftar: Entri[]; indeks: number } | null>(null);
  const [akordeonBuka, setAkordeonBuka] = useState<string | null>(null);
  const chipRefs = useRef<Partial<Record<BagianId, HTMLButtonElement | null>>>({});

  const semuaEntri = useMemo(() => (data ? bangunEntri(data) : null), [data]);

  // Chip kategori aktif digeser ke tengah wadahnya (mis. deep link
  // ?bagian=glosarium membuka chip yang di luar layar ponsel).
  useEffect(() => {
    chipRefs.current[tab]?.scrollIntoView({
      behavior: kurangGerak ? "auto" : "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [tab, kurangGerak]);

  if (!data || !semuaEntri) {
    return (
      <div className="panel p-6 text-sm text-mist">
        Codex belum bisa dimuat. Periksa koneksi lalu muat ulang halaman.
      </div>
    );
  }

  const aktif = BAGIAN.find((b) => b.id === tab) ?? BAGIAN[0];
  const kunciCari = cari.trim().toLowerCase();
  const sedangMencari = kunciCari !== "";

  const urutkanDaftar = (daftar: Entri[]) =>
    urutkan === "az" ? [...daftar].sort((a, b) => a.judul.localeCompare(b.judul)) : daftar;

  /** Daftar kategori aktif setelah subfilter dan urutan (tanpa pencarian). */
  const daftarAktif = urutkanDaftar(
    semuaEntri[tab].filter((e) => subFilter === "all" || e.sub === subFilter),
  );

  /** Hasil pencarian global, berkelompok per kategori. */
  const hasilCari = sedangMencari
    ? BAGIAN.map((b) => ({
        bagian: b,
        entri: urutkanDaftar(semuaEntri[b.id].filter((e) => e.teksCari.includes(kunciCari))),
      })).filter((g) => g.entri.length > 0)
    : [];
  const totalHasilCari = hasilCari.reduce((n, g) => n + g.entri.length, 0);

  const resetFilter = () => {
    setSubFilter("all");
    setUrutkan("default");
    setCari("");
  };

  const pilihBagian = (id: BagianId) => {
    setTab(id);
    setSubFilter("all");
    setAkordeonBuka(null);
  };

  const bukaDetail = (daftar: Entri[], entri: Entri) => {
    setDetail({ daftar, indeks: Math.max(0, daftar.indexOf(entri)) });
  };

  // ── Strip "Punyamu": data pengguna asli, kosong bila belum ada ──
  const arketipeSaya = me.data?.archetype ?? null;
  const zodiakSaya = me.data?.zodiac ?? null;
  const dimiliki = bakatSaya.data?.dimiliki ?? [];
  const entriArketipeSaya = arketipeSaya
    ? semuaEntri.archetypes.find((e) => e.kunci === `archetypes:${arketipeSaya.id}`)
    : undefined;
  const entriZodiakSaya = zodiakSaya
    ? semuaEntri.zodiacs.find((e) => e.kunci === `zodiacs:${zodiakSaya.id}`)
    : undefined;
  const entriBakatSaya = dimiliki
    .map((t) => semuaEntri.talents.find((e) => e.kunci === `talents:${t.id}`))
    .filter((e): e is Entri => Boolean(e));

  const kartuPunyamu = (
    label: string,
    isi: React.ReactNode,
  ) => (
    <div className="panel-soft min-w-0 p-3">
      <p className="truncate text-[10px] font-bold tracking-wider text-aurum-lembut uppercase">{label}</p>
      {isi}
    </div>
  );

  return (
    <div className="space-y-4">
      <FilterSheet
        buka={filterSheetBuka}
        onClose={() => setFilterSheetBuka(false)}
        sub={opsiSubfilter(tab, semuaEntri[tab])}
        subFilter={subFilter}
        onPilihSubFilter={setSubFilter}
        urutkan={urutkan}
        onPilihUrutkan={setUrutkan}
        onReset={resetFilter}
        totalItem={daftarAktif.length}
      />

      <SheetDetail
        daftar={detail?.daftar ?? null}
        indeks={detail?.indeks ?? 0}
        onGeser={(indeks) =>
          setDetail((d) =>
            d ? { daftar: d.daftar, indeks: Math.min(Math.max(indeks, 0), d.daftar.length - 1) } : d,
          )
        }
        onClose={() => setDetail(null)}
      />

      <header className="anim-rise">
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Codex Arutha</h1>
        <p className="mt-1 max-w-2xl text-xs text-mist sm:text-sm">
          Ensiklopedia karakter, bakat, zodiak, tarot, dan mekanik pengembangan diri. Ketuk kartu
          untuk detailnya.
        </p>
      </header>

      {/*
        Bilah pencarian + chip kategori menempel di bawah bilah atas aplikasi
        (tingginya 78px di ponsel, 82px di layar lebih lebar) supaya pindah
        kategori dan mencari selalu terjangkau jempol saat daftar di-scroll.
      */}
      <div className="sticky top-[77px] z-30 -mx-4 space-y-2 bg-void/90 px-4 py-2 backdrop-blur-md sm:top-[81px] sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-2">
          {/* Kotak pencarian global — target tutorial codex-cari */}
          <div className="relative min-w-0 flex-1" data-tour="codex-cari">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-mist"
              aria-hidden
            />
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari di semua kategori…"
              aria-label="Cari di semua kategori Codex"
              className="min-h-11 w-full rounded-2xl border border-line bg-void2/80 py-2.5 pr-11 pl-10 text-sm text-white placeholder:text-mist focus:border-arcana/60 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {cari ? (
              <button
                type="button"
                onClick={() => setCari("")}
                aria-label="Hapus pencarian"
                className="absolute top-1/2 right-1 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-mist hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setFilterSheetBuka(true)}
            aria-label="Buka filter dan urutan"
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-2xl border border-line bg-surface/90 px-3.5 text-xs font-semibold text-white transition hover:border-arcana/50 hover:bg-white/5 active:scale-95"
          >
            <SlidersHorizontal className="h-4 w-4 text-arcana-lembut" aria-hidden />
            <span className="hidden sm:inline">Filter</span>
            {subFilter !== "all" || urutkan !== "default" ? (
              <span className="h-1.5 w-1.5 rounded-full bg-aurum" aria-label="Filter aktif" />
            ) : null}
          </button>
        </div>

        {/* Chip kategori — target tutorial codex-bagian */}
        <nav
          aria-label="Kategori Codex"
          data-tour="codex-bagian"
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex w-max gap-1.5 pb-0.5">
            {BAGIAN.map((b) => {
              const Icon = b.icon;
              const terpilih = !sedangMencari && tab === b.id;
              return (
                <button
                  key={b.id}
                  ref={(el) => {
                    chipRefs.current[b.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    pilihBagian(b.id);
                    if (sedangMencari) setCari("");
                  }}
                  aria-pressed={terpilih}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap transition active:scale-95",
                    terpilih
                      ? "border-arcana bg-arcana/20 text-white ring-1 ring-arcana/50"
                      : "border-line bg-surface/80 text-mist hover:bg-white/5 hover:text-white",
                  )}
                >
                  <Icon
                    className={cn("h-4 w-4", terpilih ? "text-arcana-lembut" : "text-mist")}
                    aria-hidden
                  />
                  {b.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-px text-[10px] font-bold",
                      terpilih ? "bg-arcana/40 text-white" : "bg-white/5 text-mist",
                    )}
                  >
                    {semuaEntri[b.id].length}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {sedangMencari ? (
        /* ── Hasil pencarian global, berkelompok per kategori ── */
        <section aria-label="Hasil pencarian" data-tour="codex-daftar" className="space-y-5">
          <p className="px-1 text-xs text-mist" aria-live="polite">
            {totalHasilCari > 0 ? (
              <>
                <span className="font-semibold text-white">{totalHasilCari} entri</span> cocok
                dengan “{cari.trim()}” di {hasilCari.length} kategori.
              </>
            ) : (
              <>Tidak ada entri yang cocok dengan “{cari.trim()}”.</>
            )}
          </p>

          {hasilCari.map(({ bagian: b, entri }) => (
            <div key={b.id} className="space-y-2">
              <h2 className="flex items-baseline gap-2 px-1 text-sm font-bold text-white">
                {b.label}
                <span className="text-xs font-medium text-mist">{entri.length} entri</span>
              </h2>
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
                {entri.map((e) => (
                  <KartuRingkas key={e.kunci} entri={e} onClick={() => bukaDetail(entri, e)} />
                ))}
              </div>
            </div>
          ))}

          {totalHasilCari === 0 ? (
            <div className="panel px-6 py-12 text-center">
              <p className="text-sm font-semibold text-white">Tidak ada data yang cocok</p>
              <p className="mt-1 text-xs text-mist">
                Coba kata lain, misalnya nama bakat, “streak”, atau nama kartu tarot.
              </p>
              <button
                type="button"
                onClick={() => setCari("")}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Hapus pencarian
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          {/* ── Strip "Punyamu" ── */}
          <section aria-label="Punyamu" className="space-y-2">
            <h2 className="px-1 text-sm font-bold text-white">Punyamu</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {kartuPunyamu(
                "Arketipe",
                entriArketipeSaya ? (
                  <button
                    type="button"
                    onClick={() => bukaDetail(semuaEntri.archetypes, entriArketipeSaya)}
                    className="mt-1 block w-full text-left"
                    aria-label={`Arketipemu ${entriArketipeSaya.judul}. Buka detail`}
                  >
                    <span className="block truncate text-base font-bold text-white">
                      {entriArketipeSaya.judul}
                    </span>
                    <span className="block truncate text-[11px] text-mist">
                      {entriArketipeSaya.fakta}
                    </span>
                  </button>
                ) : (
                  <Link href="/onboarding" className="mt-1 block">
                    <span className="block text-[13px] font-semibold text-white">Belum ada</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-arcana-lembut">
                      Selesaikan perkenalan
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </span>
                  </Link>
                ),
              )}

              {kartuPunyamu(
                "Rasi",
                entriZodiakSaya ? (
                  <button
                    type="button"
                    onClick={() => bukaDetail(semuaEntri.zodiacs, entriZodiakSaya)}
                    className="mt-1 block w-full text-left"
                    aria-label={`Rasimu ${entriZodiakSaya.judul}. Buka detail`}
                  >
                    <span className="block truncate text-base font-bold text-white">
                      {entriZodiakSaya.judul}
                    </span>
                    <span className="block truncate text-[11px] text-mist">
                      {entriZodiakSaya.fakta}
                    </span>
                  </button>
                ) : (
                  <Link href="/onboarding" className="mt-1 block">
                    <span className="block text-[13px] font-semibold text-white">Belum ada</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-arcana-lembut">
                      Isi tanggal lahir
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </span>
                  </Link>
                ),
              )}

              {kartuPunyamu(
                "Bakat aktif",
                bakatSaya.isPending ? (
                  <span className="mt-1 block text-[13px] text-mist">Memuat…</span>
                ) : bakatSaya.isError ? (
                  <span className="mt-1 block text-[13px] text-mist">Tidak bisa dimuat</span>
                ) : entriBakatSaya.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => bukaDetail(entriBakatSaya, entriBakatSaya[0])}
                    className="mt-1 block w-full text-left"
                    aria-label={`Bakat aktifmu ${entriBakatSaya[0].judul}. Buka detail`}
                  >
                    <span className="block truncate text-base font-bold text-white">
                      {entriBakatSaya[0].judul}
                    </span>
                    <span className="block truncate text-[11px] text-mist">
                      {entriBakatSaya.length > 1
                        ? `+${entriBakatSaya.length - 1} bakat lain · ${entriBakatSaya[0].fakta}`
                        : entriBakatSaya[0].fakta}
                    </span>
                  </button>
                ) : (
                  <Link href="/bakat" className="mt-1 block">
                    <span className="block text-[13px] font-semibold text-white">Belum ada</span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-arcana-lembut">
                      Undi mulai level 2
                      <ArrowRight className="h-3 w-3" aria-hidden />
                    </span>
                  </Link>
                ),
              )}
            </div>
          </section>

          {/* ── Kepala kategori aktif ── */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
            <h2 className="text-base font-bold text-white">
              {aktif.label}{" "}
              <span className="text-xs font-medium text-mist">
                {daftarAktif.length} dari {semuaEntri[tab].length} entri
              </span>
            </h2>
            {subFilter !== "all" || urutkan !== "default" ? (
              <button
                type="button"
                onClick={resetFilter}
                className="inline-flex min-h-11 items-center gap-1 text-[11px] font-semibold text-arcana-lembut hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden />
                Reset filter
              </button>
            ) : (
              <p className="text-[11px] text-mist">{aktif.hint}</p>
            )}
          </div>

          {/* ── Daftar entri kategori aktif — target tutorial codex-daftar ── */}
          <div data-tour="codex-daftar">
            {daftarAktif.length === 0 ? (
              <div className="panel px-6 py-12 text-center">
                <p className="text-sm font-semibold text-white">Tidak ada data yang cocok</p>
                <p className="mt-1 text-xs text-mist">Coba reset filter kategori ini.</p>
                <button
                  type="button"
                  onClick={resetFilter}
                  className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Reset semua filter
                </button>
              </div>
            ) : tab === "glosarium" || tab === "rules" ? (
              <div className="space-y-2">
                {daftarAktif.map((e) => (
                  <BarisAkordeon
                    key={e.kunci}
                    entri={e}
                    terbuka={akordeonBuka === e.kunci}
                    onToggle={() =>
                      setAkordeonBuka((k) => (k === e.kunci ? null : e.kunci))
                    }
                  />
                ))}
              </div>
            ) : tab === "dimensions" ? (
              <div className="space-y-2.5">
                {daftarAktif.map((e) => {
                  const dim = e.kunci.split(":")[1]?.toLowerCase() as Dimension;
                  const warna = WARNA_DIMENSI[dim];
                  const nilai = me.data?.character?.[dim];
                  return (
                    <button
                      key={e.kunci}
                      type="button"
                      onClick={() => bukaDetail(daftarAktif, e)}
                      aria-label={`${e.judul}${typeof nilai === "number" ? `, nilaimu ${Math.round(nilai)}` : ""}. Buka detail`}
                      className="panel-soft flex min-h-11 w-full items-center gap-3 p-3.5 text-left transition hover:border-arcana/40 hover:bg-white/[0.03] active:scale-[0.995]"
                    >
                      <span
                        className={cn(
                          "grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1",
                          warna?.cincin ?? "bg-white/5 ring-white/10",
                        )}
                      >
                        {e.ikon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-bold text-white">{e.judul}</span>
                          {typeof nilai === "number" ? (
                            <span className={cn("shrink-0 text-sm font-bold", warna?.teks)}>
                              {Math.round(nilai)}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-mist">
                          {e.fakta}
                        </span>
                        {typeof nilai === "number" ? (
                          <span
                            className="mt-2 block h-1.5 overflow-hidden rounded-full bg-void2"
                            role="progressbar"
                            aria-valuenow={Math.round(nilai)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Nilai ${e.judul}`}
                          >
                            <span
                              className={cn("block h-full rounded-full", warna?.bilah ?? "bg-arcana-kuat")}
                              style={{ width: `${Math.min(100, Math.max(0, nilai))}%` }}
                            />
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-redup" aria-hidden />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
                {daftarAktif.map((e) => (
                  <KartuRingkas key={e.kunci} entri={e} onClick={() => bukaDetail(daftarAktif, e)} />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
