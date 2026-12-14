"use client";

import { ArrowUpCircle, CheckCircle2, Download, ExternalLink, RefreshCw, Smartphone } from "lucide-react";
import { useState } from "react";
import {
  URL_RILIS,
  adaPembaruan,
  ambilRilisTerbaru,
  formatUkuran,
  type RilisArutha,
} from "@/lib/pembaruan";
import { NATIVE } from "@/lib/platform";
import { VERSI_APLIKASI } from "@/lib/versi-aplikasi";
import { Button } from "./ui/button";

/**
 * Bagian pembaruan/aplikasi di Pengaturan, beda isi antara aplikasi & web:
 *
 * - **Di aplikasi Android — "Pembaruan".** *Cek update* membaca rilis
 *   terbaru GitHub (termasuk pra-rilis uji) dan membandingkannya dengan
 *   versi terpasang; tidak ada pemeriksaan diam-diam di latar belakang.
 *   *Update langsung* HANYA aktif bila pemeriksaan menemukan versi yang
 *   lebih baru: sebelum dicek, saat memeriksa, saat gagal, dan terutama
 *   bila versi terpasang sudah yang terbaru, tombol itu nonaktif dan tidak
 *   bisa diklik (labelnya berubah jadi "Sudah terbaru"). Bila aktif, ia
 *   membuka unduhan APK rilis terbaru lewat peramban sistem; sesudah
 *   terunduh Android menampilkan pemasangnya dan meminta izin memasang —
 *   aplikasi tidak bisa memasang APK sendiri tanpa izin itu.
 * - **Di browser/web — "Aplikasi Android".** Versi web selalu terbaru
 *   begitu halaman dimuat, jadi tidak ada tombol update APK di sini.
 *   Sebagai gantinya satu tombol memasang aplikasi Android yang mengarah
 *   ke halaman unduh/rilis resmi GitHub Releases Aruthtales/arutha.
 */

type Keadaan =
  | { jenis: "awal" }
  | { jenis: "memeriksa" }
  | { jenis: "hasil"; rilis: RilisArutha; lebihBaru: boolean }
  | { jenis: "galat"; pesan: string };

function bukaDiLuar(url: string) {
  // Di WebView Android, "_blank" diserahkan Capacitor ke peramban sistem;
  // unduhan APK pun ditangani peramban/pengunduh sistem, bukan WebView.
  window.open(url, "_blank", "noopener,noreferrer");
}

export function PembaruanAplikasi() {
  const [keadaan, setKeadaan] = useState<Keadaan>({ jenis: "awal" });
  const [mengunduh, setMengunduh] = useState(false);

  // Web: tidak ada pembaruan APK yang perlu dicek/dipasang dari sini.
  if (!NATIVE) {
    return (
      <section className="panel p-5 sm:p-6" aria-labelledby="judul-aplikasi-android">
        <h2
          id="judul-aplikasi-android"
          className="flex items-center gap-2 text-sm font-semibold text-white"
        >
          <Smartphone className="h-4 w-4 text-aurum" aria-hidden />
          Aplikasi Android
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-mist">
          Kamu membuka Arutha versi web, yang selalu terbaru setiap halaman dimuat. Mau Arutha di
          HP? Pasang aplikasi Android-nya dari halaman rilis resmi kami di GitHub — unduh berkas
          APK terbarunya di sana, lalu buka di HP untuk memasangnya.
        </p>
        <div className="mt-4">
          <a
            href={URL_RILIS}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-arcana-kuat px-5 text-sm font-semibold text-white transition-all duration-200 hover:bg-arcana2 active:scale-[0.98] min-[420px]:w-auto"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden />
            Pasang aplikasi Android
            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
          </a>
        </div>
      </section>
    );
  }

  const adaBaru = keadaan.jenis === "hasil" && keadaan.lebihBaru;
  const sudahTerbaru = keadaan.jenis === "hasil" && !keadaan.lebihBaru;

  async function cekUpdate() {
    setKeadaan({ jenis: "memeriksa" });
    try {
      const rilis = await ambilRilisTerbaru();
      setKeadaan({ jenis: "hasil", rilis, lebihBaru: adaPembaruan(rilis) });
    } catch (galat) {
      setKeadaan({
        jenis: "galat",
        pesan: galat instanceof Error ? galat.message : "Pemeriksaan pembaruan gagal.",
      });
    }
  }

  async function updateLangsung() {
    // Gerbang keras: hanya versi yang terbukti lebih baru yang boleh
    // diunduh. Tombolnya pun nonaktif di keadaan lain, ini lapis kedua.
    if (keadaan.jenis !== "hasil" || !keadaan.lebihBaru) return;
    setMengunduh(true);
    try {
      // Ambil ulang rilis terbaru saat tombol ditekan, bukan hasil cek
      // lama, supaya APK yang diunduh benar-benar yang paling baru — dan
      // periksa lagi sesudahnya: bila ternyata sudah tidak lebih baru
      // (mis. baru saja diperbarui), jangan unduh apa pun.
      const rilis = await ambilRilisTerbaru();
      const lebihBaru = adaPembaruan(rilis);
      setKeadaan({ jenis: "hasil", rilis, lebihBaru });
      if (!lebihBaru) return;
      if (rilis.urlApk) {
        bukaDiLuar(rilis.urlApk);
      } else {
        setKeadaan({
          jenis: "galat",
          pesan: `Rilis ${rilis.tag} tidak membawa berkas APK. Halaman rilisnya bisa dibuka dari tautan di bawah.`,
        });
      }
    } catch (galat) {
      setKeadaan({
        jenis: "galat",
        pesan: galat instanceof Error ? galat.message : "Unduhan pembaruan gagal dimulai.",
      });
    } finally {
      setMengunduh(false);
    }
  }

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="judul-pembaruan">
      <h2
        id="judul-pembaruan"
        className="flex items-center gap-2 text-sm font-semibold text-white"
      >
        <ArrowUpCircle className="h-4 w-4 text-aurum" aria-hidden />
        Pembaruan
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-mist">
        Versi terpasang: <span className="font-medium text-white">Arutha {VERSI_APLIKASI}</span>.
        Pembaruan diterbitkan lewat GitHub Releases; periksa di sini, lalu unduh dan pasang APK
        terbarunya bila ada.
      </p>

      {/* Dua tombol sejajar, lebar & tinggi sama persis (grid dua kolom
          sama besar); di layar sangat sempit bertumpuk sama lebar. */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
        <Button
          variant="outline"
          className="h-11 w-full min-w-0 px-3 text-[13px] whitespace-nowrap sm:text-sm"
          loading={keadaan.jenis === "memeriksa"}
          onClick={cekUpdate}
        >
          <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
          Cek update
        </Button>
        <Button
          className="h-11 w-full min-w-0 px-3 text-[13px] whitespace-nowrap disabled:bg-surface2/60 disabled:text-mist disabled:opacity-100 sm:text-sm"
          loading={mengunduh}
          disabled={!adaBaru}
          aria-disabled={!adaBaru}
          title={
            sudahTerbaru
              ? `Arutha ${VERSI_APLIKASI} sudah versi terbaru`
              : adaBaru
                ? "Unduh dan pasang versi terbaru"
                : "Tekan “Cek update” dulu untuk memeriksa versi terbaru"
          }
          onClick={updateLangsung}
        >
          {sudahTerbaru ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
              Sudah terbaru
            </>
          ) : (
            <>
              <Download className="h-4 w-4 shrink-0" aria-hidden />
              Update langsung
            </>
          )}
        </Button>
      </div>

      <div aria-live="polite">
        {keadaan.jenis === "awal" ? (
          <p className="mt-3 text-xs leading-relaxed text-mist">
            Tekan “Cek update” untuk memeriksa versi terbaru. Tombol “Update langsung” aktif hanya
            bila ada versi yang lebih baru dari {VERSI_APLIKASI}.
          </p>
        ) : keadaan.jenis === "memeriksa" ? (
          <p className="mt-3 text-sm text-mist">Memeriksa rilis terbaru…</p>
        ) : keadaan.jenis === "galat" ? (
          <p className="mt-3 text-sm text-bahaya" role="alert">
            {keadaan.pesan}{" "}
            <a
              href={URL_RILIS}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-arcana-lembut underline underline-offset-4"
            >
              Buka halaman rilis
            </a>
          </p>
        ) : (
          <div className="mt-3 rounded-xl border border-line bg-void2/50 px-3.5 py-3 text-sm leading-relaxed">
            {keadaan.lebihBaru ? (
              <p className="flex items-start gap-2 text-white">
                <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-aurum" aria-hidden />
                <span>
                  Ada pembaruan: <strong>Arutha {keadaan.rilis.versi}</strong>
                  {keadaan.rilis.praRilis ? " (pra-rilis uji)" : ""} sudah terbit, versi
                  terpasangmu {VERSI_APLIKASI}. Tekan “Update langsung” untuk mengunduh APK-nya;
                  Android akan meminta izin memasang saat berkasnya dibuka.
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-2 text-mist">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-raga" aria-hidden />
                <span>
                  Arutha {VERSI_APLIKASI} yang terpasang sudah yang terbaru, tidak ada yang perlu
                  diperbarui. Rilis terakhir di GitHub: {keadaan.rilis.tag}
                  {keadaan.rilis.praRilis ? " (pra-rilis uji)" : ""}.
                </span>
              </p>
            )}
            <p className="mt-1.5 text-xs text-mist">
              {keadaan.rilis.ukuranApk
                ? `Ukuran APK ${formatUkuran(keadaan.rilis.ukuranApk)}. `
                : ""}
              <a
                href={keadaan.rilis.urlHalaman}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-arcana-lembut underline underline-offset-4"
              >
                Lihat catatan rilis {keadaan.rilis.tag}
              </a>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
