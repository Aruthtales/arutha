"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api-client";

/**
 * Alamat tampil untuk satu foto, apa pun bentuk sumbernya.
 *
 * Ada tiga bentuk `src` di Arutha:
 * - `blob:` / `data:` / `http(s):` — bisa langsung dipasang ke `<img>`.
 *   Bentuk `blob:` dipakai pratinjau foto yang baru dipilih pengguna.
 * - `/uploads/...` — berkas di penyimpanan terlindung; elemen `<img>` tidak
 *   bisa menyisipkan header Authorization, jadi isinya diambil dulu lewat
 *   `api.ambilGambar` lalu ditampilkan dari object URL.
 * - kosong — tidak ada foto, pemanggil menampilkan inisial.
 *
 * Pengambilan `/uploads/...` memakai cache bersama per sesi berkunci `src`:
 * hasil sukses, hasil gagal (negatif), dan permintaan yang sedang berjalan
 * semuanya dipakai bersama antar komponen dan antar halaman. Tanpa itu,
 * avatar lama yang berkasnya sudah hilang permanen (404) diminta ulang oleh
 * setiap komponen di setiap perpindahan halaman — konsol penuh 404 yang
 * sama dan jaringan terbuang untuk jawaban yang sudah diketahui.
 *
 * Kegagalan 404 juga dicatat persisten di localStorage: nama berkas unggahan
 * adalah UUID sekali pakai, jadi berkas yang terbukti tidak ada tidak akan
 * pernah ada lagi dengan nama yang sama. Tanpa catatan persisten ini, cache
 * per sesi saja membuat 404 yang sama muncul lagi sekali di setiap muat
 * ulang halaman sampai referensi yatimnya bersih dari data. Kegagalan lain
 * (jaringan, 401, 500) tidak dicatat persisten — itu bisa pulih.
 *
 * Object URL hasil sukses ditahan cache selama sesi (itulah gunanya cache:
 * pindah halaman tidak mengambil ulang), dan dilepas hanya bila entri
 * ditandai gagal. Jumlahnya terbatas pada avatar berbeda yang benar-benar
 * tampil dalam satu sesi.
 */

type EntriFoto = {
  alamat: string | null;
  gagal: boolean;
  pendengar: Set<() => void>;
};

const cacheFoto = new Map<string, EntriFoto>();

const KUNCI_GAGAL_PERSISTEN = "arutha-foto-tidak-ada-v1";
const MAKS_GAGAL_PERSISTEN = 200;

let gagalPersisten: Set<string> | null = null;

function bacaGagalPersisten(): Set<string> {
  if (gagalPersisten) return gagalPersisten;
  gagalPersisten = new Set();
  try {
    const mentah = window.localStorage.getItem(KUNCI_GAGAL_PERSISTEN);
    const daftar: unknown = mentah ? JSON.parse(mentah) : [];
    if (Array.isArray(daftar)) {
      for (const src of daftar) {
        if (typeof src === "string" && src.startsWith("/uploads/")) gagalPersisten.add(src);
      }
    }
  } catch {
    // localStorage tidak tersedia (mode privat dsb.) — cache per sesi saja.
  }
  return gagalPersisten;
}

function catatGagalPersisten(src: string) {
  const daftar = bacaGagalPersisten();
  daftar.add(src);
  try {
    window.localStorage.setItem(
      KUNCI_GAGAL_PERSISTEN,
      JSON.stringify([...daftar].slice(-MAKS_GAGAL_PERSISTEN)),
    );
  } catch {
    // Penuh/ditolak — abaikan, cache per sesi tetap bekerja.
  }
}

function beriTahu(entri: EntriFoto) {
  for (const dengar of entri.pendengar) dengar();
}

/** Ambil entri cache untuk `src`, mulai pengambilannya bila belum ada. */
function entriUntuk(src: string): EntriFoto {
  const ada = cacheFoto.get(src);
  if (ada) return ada;

  const entri: EntriFoto = { alamat: null, gagal: false, pendengar: new Set() };
  cacheFoto.set(src, entri);
  if (bacaGagalPersisten().has(src)) {
    // Sudah terbukti 404 pada sesi sebelumnya: jangan diminta lagi sama
    // sekali, langsung tampilkan inisial.
    entri.gagal = true;
    return entri;
  }
  void api
    .ambilGambar(src)
    .then((url) => {
      entri.alamat = url;
      beriTahu(entri);
    })
    .catch((error: unknown) => {
      // Kegagalan ikut di-cache (negatif): berkas yang tidak ada tidak akan
      // ada lagi dalam sesi ini, jadi jangan diminta berulang-ulang. Khusus
      // 404 dicatat persisten antar sesi; kegagalan lain hanya per sesi.
      entri.gagal = true;
      if (error instanceof ApiError && error.status === 404) catatGagalPersisten(src);
      beriTahu(entri);
    });
  return entri;
}

export function useSumberFoto(src: string | null | undefined) {
  const [, paksaRender] = useState(0);
  // Kegagalan <img> untuk src non-upload (blob/http) dicatat lokal per src,
  // supaya kegagalan foto lama tidak menyembunyikan foto baru.
  const [gagalLokal, setGagalLokal] = useState<string | null>(null);

  const unggahan = src?.startsWith("/uploads/") ? src : null;

  useEffect(() => {
    if (!unggahan) return;
    const entri = entriUntuk(unggahan);
    const dengar = () => paksaRender((n) => n + 1);
    entri.pendengar.add(dengar);
    // Hasil mungkin sudah tiba sebelum pendengar terpasang.
    dengar();
    return () => {
      entri.pendengar.delete(dengar);
    };
  }, [unggahan]);

  const entri = unggahan ? cacheFoto.get(unggahan) : undefined;
  const sumber = !src ? null : unggahan ? (entri?.alamat ?? null) : src;
  const gagal = unggahan ? (entri?.gagal ?? false) : gagalLokal === src && src !== null;

  /** Tandai `<img>` gagal memuat, untuk `src` yang sedang tampil saja. */
  const tandaiGagal = useCallback(() => {
    if (!src) return;
    if (src.startsWith("/uploads/")) {
      const entri = entriUntuk(src);
      if (entri.alamat) URL.revokeObjectURL(entri.alamat);
      entri.alamat = null;
      entri.gagal = true;
      beriTahu(entri);
    } else {
      setGagalLokal(src);
    }
  }, [src]);

  return { sumber, gagal, tandaiGagal };
}
