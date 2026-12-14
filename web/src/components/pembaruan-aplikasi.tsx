"use client";

import { ArrowUpCircle, CheckCircle2, Download, ExternalLink, RefreshCw } from "lucide-react";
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
 * Bagian "Pembaruan" di Pengaturan.
 *
 * - **Cek update** membaca rilis terbaru GitHub (termasuk pra-rilis uji)
 *   dan membandingkannya dengan versi terpasang, lalu memberitahu hasilnya
 *   di sini — tidak ada pemeriksaan diam-diam di latar belakang.
 * - **Update langsung** di Android membuka unduhan APK rilis terbaru lewat
 *   peramban sistem; sesudah terunduh, Android menampilkan pemasangnya dan
 *   meminta izin memasang. Aplikasi tidak bisa memasang APK sendiri tanpa
 *   izin itu (batas keamanan Android), jadi tombol ini mengantar sampai ke
 *   pintu pemasang, bukan memasang diam-diam.
 * - Di web tidak ada APK yang dipaksakan: tombolnya membuka halaman rilis,
 *   karena versi web selalu yang terbaru begitu halaman dimuat ulang.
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
    if (!NATIVE) {
      bukaDiLuar(URL_RILIS);
      return;
    }
    setMengunduh(true);
    try {
      // Selalu ambil rilis terbaru saat tombol ditekan, bukan hasil cek
      // lama, supaya APK yang diunduh benar-benar yang paling baru.
      const rilis =
        keadaan.jenis === "hasil" ? keadaan.rilis : await ambilRilisTerbaru();
      if (rilis.urlApk) {
        bukaDiLuar(rilis.urlApk);
        setKeadaan({ jenis: "hasil", rilis, lebihBaru: adaPembaruan(rilis) });
      } else {
        setKeadaan({
          jenis: "galat",
          pesan: `Rilis ${rilis.tag} tidak membawa berkas APK. Halaman rilisnya bisa dibuka dari tombol di bawah.`,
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
        {NATIVE ? (
          <>
            Versi terpasang: <span className="font-medium text-white">Arutha {VERSI_APLIKASI}</span>
            . Pembaruan diterbitkan lewat GitHub Releases; periksa di sini, lalu unduh dan pasang
            APK terbarunya bila ada.
          </>
        ) : (
          <>
            Kamu membuka Arutha versi web, yang selalu terbaru setiap halaman dimuat. Aplikasi
            Android-nya diperbarui lewat GitHub Releases.
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <Button
          variant="outline"
          className="min-h-11"
          loading={keadaan.jenis === "memeriksa"}
          onClick={cekUpdate}
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Cek update
        </Button>
        <Button className="min-h-11" loading={mengunduh} onClick={updateLangsung}>
          {NATIVE ? (
            <>
              <Download className="h-4 w-4" aria-hidden />
              Update langsung
            </>
          ) : (
            <>
              <ExternalLink className="h-4 w-4" aria-hidden />
              Update langsung
            </>
          )}
        </Button>
      </div>

      <div aria-live="polite">
        {keadaan.jenis === "memeriksa" ? (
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
        ) : keadaan.jenis === "hasil" ? (
          <div className="mt-3 rounded-xl border border-line bg-void2/50 px-3.5 py-3 text-sm leading-relaxed">
            {keadaan.lebihBaru ? (
              <p className="flex items-start gap-2 text-white">
                <ArrowUpCircle className="mt-0.5 h-4 w-4 shrink-0 text-aurum" aria-hidden />
                <span>
                  Ada pembaruan: <strong>Arutha {keadaan.rilis.versi}</strong>
                  {keadaan.rilis.praRilis ? " (pra-rilis uji)" : ""} sudah terbit, versi
                  terpasangmu {VERSI_APLIKASI}.
                  {NATIVE
                    ? " Tekan “Update langsung” untuk mengunduh APK-nya; Android akan meminta izin memasang saat berkasnya dibuka."
                    : " Unduh APK terbarunya dari halaman rilis untuk aplikasi Android."}
                </span>
              </p>
            ) : (
              <p className="flex items-start gap-2 text-mist">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-raga" aria-hidden />
                <span>
                  {NATIVE
                    ? `Arutha ${VERSI_APLIKASI} yang terpasang sudah yang terbaru. `
                    : "Belum ada rilis yang lebih baru dari versi aplikasi saat ini. "}
                  Rilis terakhir di GitHub: {keadaan.rilis.tag}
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
        ) : null}
      </div>
    </section>
  );
}
