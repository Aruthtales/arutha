"use client";

import { motion } from "framer-motion";
import { AlertCircle, Loader2, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useChat } from "@/hooks/use-ai";
import { ApiError, api } from "@/lib/api-client";
import type { ChatLog, ChatTurn } from "@/lib/types";
import { NAMA_PENDAMPING } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Bubble extends ChatTurn {
  id: number;
  waktu?: string;
}

/** Percobaan yang gagal, disimpan supaya bisa dikirim ulang tanpa mengetik lagi. */
interface Gagal {
  pesan: string;
  riwayat: ChatTurn[];
  kiriman: string;
}

/** Contoh pertanyaan supaya pengguna baru langsung bisa mencoba: campuran
 *  strategi dan perasaan, karena pendampingnya satu orang yang sama. */
const SARAN: string[] = [
  "Aku nunda tugas besar terus. Bantu pecah jadi langkah kecil.",
  "Hari ini berat dan aku nggak tahu kenapa.",
  "Buatkan rencana belajar 7 hari yang realistis.",
  "Besok ada presentasi, aku cemas.",
];

function logKeGiliran(logs: ChatLog[]): Bubble[] {
  const out: Bubble[] = [];
  let id = 0;
  // logs datang terbaru-dulu; balik agar urut waktu.
  for (const log of [...logs].reverse()) {
    out.push({ id: ++id, role: "user", content: log.message, waktu: log.created_at });
    if (log.response) {
      // Riwayat lama bisa bermode arbiter/soulguard; semuanya kini
      // ditampilkan sebagai Soul Arbiter, tokoh yang sama.
      out.push({ id: ++id, role: "assistant", content: log.response, waktu: log.created_at });
    }
  }
  return out;
}

/**
 * Menerjemahkan kegagalan jaringan atau server menjadi satu kalimat yang bisa
 * dimengerti pengguna.
 *
 * "Terjadi kesalahan, coba lagi." adalah pesan bawaan klien saat server tidak
 * mengirim keterangan apa pun. Menampilkannya mentah tidak menolong siapa pun,
 * jadi kalimat itu diganti dengan penjelasan yang lebih jujur.
 */
function pesanGagal(e: unknown): string {
  if (e instanceof ApiError) {
    const m = e.message?.trim();
    if (m && m !== "Terjadi kesalahan, coba lagi.") return m;
  }
  return "Pesanmu belum sampai. Jaringan sedang tidak bersahabat, atau servernya sedang beristirahat sebentar.";
}

/** Penanda sebaris: **tebal**, *miring*, dan `kode`, tanpa HTML mentah. */
function sebaris(teks: string) {
  return teks.split(/(\*\*.+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`)/g).map((bagian, i) => {
    if (bagian.startsWith("**") && bagian.endsWith("**") && bagian.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {bagian.slice(2, -2)}
        </strong>
      );
    }
    if (bagian.startsWith("*") && bagian.endsWith("*") && bagian.length > 2) {
      return <em key={i}>{bagian.slice(1, -1)}</em>;
    }
    if (bagian.startsWith("`") && bagian.endsWith("`") && bagian.length > 2) {
      return (
        <code key={i} className="rounded bg-void2/70 px-1 py-0.5 text-[13px]">
          {bagian.slice(1, -1)}
        </code>
      );
    }
    return bagian;
  });
}

/**
 * Isi satu balasan pendamping, dirender sebagai markdown yang rapi.
 *
 * Model kadang tetap menulis penanda markdown walau sudah dilarang di prompt
 * dan dibersihkan server. Di sini penanda itu diterjemahkan jadi tampilan
 * sungguhan — judul kecil, daftar berbutir/bernomor, tebal, miring — supaya
 * tidak ada lagi `*`, `###`, atau `---` mentah di gelembung. Semuanya
 * dibangun sebagai elemen React dari teks, jadi HTML dari model tidak pernah
 * dieksekusi.
 */
function Isi({ teks }: { teks: string }) {
  const potongan = teks.split("```");
  return (
    <>
      {potongan.map((bagian, i) => {
        if (i % 2 === 1) {
          const baris = bagian.replace(/^\n/, "").replace(/\n$/, "").split("\n");
          // Baris pertama blok kode biasanya nama bahasa; tidak perlu dicetak.
          if (baris.length > 1 && /^[\w+#.-]{1,20}$/.test(baris[0].trim())) baris.shift();
          return (
            <pre
              key={i}
              className="overflow-x-auto rounded-lg border border-line bg-void2/70 p-3 text-[12.5px] leading-relaxed text-white/90"
            >
              <code>{baris.join("\n")}</code>
            </pre>
          );
        }
        return <Blok key={i} teks={bagian} />;
      })}
    </>
  );
}

/** Blok teks biasa: paragraf, judul kecil, dan daftar. */
function Blok({ teks }: { teks: string }) {
  const baris = teks.split("\n");
  const keluar: React.ReactNode[] = [];
  let paragraf: string[] = [];
  let daftar: { nomor: boolean; butir: string[] } | null = null;

  const tutupParagraf = () => {
    if (paragraf.length === 0) return;
    const isi = paragraf.join(" ").trim();
    paragraf = [];
    if (isi) keluar.push(<p key={keluar.length}>{sebaris(isi)}</p>);
  };
  const tutupDaftar = () => {
    if (!daftar) return;
    const { nomor, butir } = daftar;
    daftar = null;
    const Tag = nomor ? "ol" : "ul";
    keluar.push(
      <Tag
        key={keluar.length}
        className={nomor ? "list-decimal space-y-1.5 pl-5" : "list-disc space-y-1.5 pl-5"}
      >
        {butir.map((b, j) => (
          <li key={j}>{sebaris(b)}</li>
        ))}
      </Tag>,
    );
  };

  for (const mentah of baris) {
    const b = mentah.trim();
    if (!b) {
      tutupParagraf();
      tutupDaftar();
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(b)) continue; // garis pemisah: buang
    const judul = b.match(/^#{1,6}\s+(.*)$/);
    if (judul) {
      tutupParagraf();
      tutupDaftar();
      keluar.push(
        <p key={keluar.length} className="font-semibold text-white">
          {sebaris(judul[1])}
        </p>,
      );
      continue;
    }
    const butir = b.match(/^(?:[-*+]\s+)(.*)$/);
    const bernomor = b.match(/^\d+[.)]\s+(.*)$/);
    if (butir || bernomor) {
      tutupParagraf();
      const nomor = Boolean(bernomor);
      if (!daftar || daftar.nomor !== nomor) {
        tutupDaftar();
        daftar = { nomor, butir: [] };
      }
      daftar.butir.push((butir ?? bernomor)![1]);
      continue;
    }
    tutupDaftar();
    paragraf.push(b);
  }
  tutupParagraf();
  tutupDaftar();
  return <>{keluar}</>;
}

/** Jam kecil di sudut gelembung, zona Arutha (WIB) supaya sama di mana pun. */
function jamKecil(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(d);
}

/** Tanda bahwa pendamping sedang menyusun jawaban. */
function SedangMenyusun({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2.5" aria-live="polite">
      <span className="flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="h-1 w-1 rounded-full bg-aurum-lembut"
            animate={{ opacity: [0.25, 1, 0.25] }}
            transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.16 }}
          />
        ))}
      </span>
      <span className="text-xs text-mist">{label} sedang menyusun...</span>
    </div>
  );
}

export function CompanionChat({ initial = [] }: { initial?: ChatLog[] }) {
  const [pesan, setPesan] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>(() => logKeGiliran(initial));
  const [gagal, setGagal] = useState<Gagal | null>(null);
  const chat = useChat();
  const ruang = useRef<HTMLDivElement>(null);
  const kotak = useRef<HTMLTextAreaElement>(null);

  // Di web riwayat sudah datang dari render server; di Android diambil di sini.
  const { data: riwayat } = useQuery({
    queryKey: ["ai-history"],
    queryFn: async () => (await api.aiHistory(12)).history ?? [],
    initialData: initial.length > 0 ? initial : undefined,
  });

  const terisi = useRef(false);
  useEffect(() => {
    if (terisi.current || !riwayat || riwayat.length === 0) return;
    terisi.current = true;
    setBubbles(logKeGiliran(riwayat));
  }, [riwayat]);


  // Gulirkan HANYA ruang percakapan, bukan seluruh halaman. Memakai
  // `scrollIntoView` di ponsel ikut menggeser halaman, sehingga bilah atas dan
  // kotak pesan terlihat melompat setiap kali ada balasan baru.
  useEffect(() => {
    const el = ruang.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [bubbles.length, chat.isPending, gagal]);

  // Kotak pesan tumbuh mengikuti isinya, sampai batas tinggi tertentu.
  useEffect(() => {
    const el = kotak.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [pesan]);

  function kirim(teks: string, ulang?: Gagal) {
    const kiriman = ulang ? ulang.kiriman : teks.trim();
    if (!kiriman || chat.isPending) return;

    // Riwayat yang dikirim tidak boleh memuat pesan yang sedang dikirim.
    // Pada percobaan ulang, pesan itu sudah ada di dalam gelembung, jadi
    // riwayat aslinya disimpan pada `Gagal` dan dipakai kembali apa adanya.
    const riwayatKirim: ChatTurn[] = ulang
      ? ulang.riwayat
      : bubbles.map((b) => ({ role: b.role, content: b.content }));

    if (!ulang) {
      setBubbles((prev) => [
        ...prev,
        { id: Date.now(), role: "user", content: kiriman, waktu: new Date().toISOString() },
      ]);
      setPesan("");
    }
    setGagal(null);

    chat.mutate(
      { mode: "soul-arbiter", message: kiriman, history: riwayatKirim },
      {
        onSuccess: (data) => {
          setBubbles((prev) => [
            ...prev,
            { id: Date.now() + 1, role: "assistant", content: data.reply, waktu: new Date().toISOString() },
          ]);
        },
        onError: (e) => setGagal({ pesan: pesanGagal(e), riwayat: riwayatKirim, kiriman }),
      },
    );
  }

  const kosong = bubbles.length === 0;

  return (
    // Ruang percakapan memakai seluruh sisa tinggi layar; hanya daftar
    // pesan yang bergeser, kepala ruangan dan kotak tulis tetap diam.
    <div className="flex min-h-0 flex-1 flex-col" data-tour="pendamping-chat">
      <div
        ref={ruang}
        className="flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-3 py-4 sm:px-4 lg:px-8 lg:py-6"
      >
        {kosong ? (
          <div className="mx-auto max-w-xl pt-6">
            <p className="text-center text-sm leading-relaxed text-mist">
              {NAMA_PENDAMPING} siap menemani. Mau menyusun rencana atau sekadar
              bercerita, tulis saja.
            </p>
            <div className="mt-5 flex flex-col items-stretch gap-2">
              {SARAN.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => kirim(s)}
                  className="min-h-11 rounded-2xl border border-line bg-surface/70 px-4 py-2.5 text-left text-[13.5px] leading-snug text-mist transition hover:border-arcana/50 hover:text-white"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {bubbles.map((b, i) => {
          const pengguna = b.role === "user";
          // Pesan berurutan dari pengirim yang sama dirapatkan jaraknya,
          // seperti aplikasi obrolan pada umumnya.
          const sekelompok = i > 0 && bubbles[i - 1].role === b.role;
          const jam = jamKecil(b.waktu);
          return (
            <motion.div
              key={b.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 340, damping: 32 }}
              className={cn("flex", pengguna ? "justify-end" : "justify-start", sekelompok && "-mt-1")}
            >
              <div
                className={cn(
                  "max-w-[82%] px-3.5 py-2.5 text-[15px] leading-relaxed break-words min-[480px]:max-w-[76%] sm:max-w-[72%] lg:max-w-[74%] lg:px-5 lg:py-3.5",
                  pengguna
                    ? "rounded-3xl rounded-br-md bg-arcana-kuat text-white"
                    : "rounded-3xl rounded-bl-md border border-line/70 bg-surface text-white/95",
                )}
              >
                {pengguna ? (
                  <p className="whitespace-pre-wrap">{b.content}</p>
                ) : (
                  <div className="space-y-2.5">
                    <Isi teks={b.content} />
                  </div>
                )}
                {jam ? (
                  <p
                    className={cn(
                      "mt-1 text-right text-[10px] leading-none",
                      pengguna ? "text-white/60" : "text-mist/80",
                    )}
                  >
                    {jam}
                  </p>
                ) : null}
              </div>
            </motion.div>
          );
        })}

        {gagal ? (
          <div className="flex justify-start">
            <div className="max-w-[82%] rounded-3xl rounded-bl-md border border-bahaya/35 bg-surface px-3.5 py-3 sm:max-w-[72%] lg:max-w-[74%]">
              <div className="flex gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-bahaya" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-relaxed text-white/90">{gagal.pesan}</p>
                  <button
                    type="button"
                    onClick={() => kirim("", gagal)}
                    className="mt-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-3 text-[12.5px] font-medium text-mist transition hover:border-arcana/60 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Coba lagi
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {chat.isPending ? (
          <div className="flex justify-start">
            <div className="rounded-3xl rounded-bl-md border border-line/70 bg-surface px-3.5 py-3">
              <SedangMenyusun label={NAMA_PENDAMPING} />
            </div>
          </div>
        ) : null}
      </div>

      {/* Kotak pesan menempel di bawah ruangan; jarak bawahnya mengikuti
          safe-area perangkat supaya tidak tertutup bilah gestur. */}
      <div className="shrink-0 border-t border-line/60 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 lg:px-8">
        <div className="flex items-end gap-2">
          <textarea
            ref={kotak}
            value={pesan}
            onChange={(e) => setPesan(e.target.value)}
            onKeyDown={(e) => {
              // `isComposing` mencegah Enter ikut mengirim saat pengguna masih
              // memilih kata di papan ketik ponsel.
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                kirim(pesan);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Tulis untuk Soul Arbiter..."
            aria-label="Tulis pesan untuk Soul Arbiter"
            className="max-h-[132px] min-h-[44px] flex-1 resize-none rounded-3xl border border-line bg-surface px-4 py-3 text-[15px] leading-snug text-white outline-none transition placeholder:text-mist focus:border-arcana/60"
          />
          <button
            type="button"
            onClick={() => kirim(pesan)}
            disabled={!pesan.trim() || chat.isPending}
            aria-label="Kirim pesan"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-arcana-kuat text-white transition hover:bg-arcana2 disabled:opacity-40"
          >
            {chat.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Send className="h-4 w-4" aria-hidden />
            )}
          </button>
        </div>
        {pesan.length > 3500 ? (
          <p className="mt-1.5 text-right text-[11px] text-mist">{pesan.length}/4000</p>
        ) : (
          <p className="mt-1.5 hidden text-[11px] text-mist sm:block">
            Enter mengirim, Shift+Enter membuat baris baru.
          </p>
        )}
      </div>
    </div>
  );
}
