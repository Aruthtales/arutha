"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";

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
 * Hasil pengambilan disimpan bersama `src` yang memintanya, dan hanya dipakai
 * bila `src` itu masih yang sekarang. Tanpa penanda itu, foto lama tetap
 * tampil menutupi `src` baru: persis bug pratinjau foto profil, di mana foto
 * yang baru dipilih tidak terlihat sampai panel disimpan dan dibuka lagi.
 * Status gagal ikut terikat pada `src`-nya, jadi kegagalan foto lama tidak
 * ikut menyembunyikan foto baru.
 */
export function useSumberFoto(src: string | null | undefined) {
  const [hasil, setHasil] = useState<{
    untuk: string;
    alamat: string | null;
    gagal: boolean;
  } | null>(null);

  useEffect(() => {
    if (!src?.startsWith("/uploads/")) return;
    let aktif = true;
    let blob: string | null = null;
    void api
      .ambilGambar(src)
      .then((url) => {
        if (aktif) {
          blob = url;
          setHasil({ untuk: src, alamat: url, gagal: false });
        } else URL.revokeObjectURL(url);
      })
      .catch(() => {
        if (aktif) setHasil({ untuk: src, alamat: null, gagal: true });
      });
    return () => {
      aktif = false;
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [src]);

  const cocok = hasil && hasil.untuk === src ? hasil : null;
  const sumber = !src
    ? null
    : src.startsWith("/uploads/")
      ? (cocok?.alamat ?? null)
      : src;
  const gagal = cocok?.gagal ?? false;

  /** Tandai `<img>` gagal memuat, untuk `src` yang sedang tampil saja. */
  const tandaiGagal = useCallback(() => {
    if (src) setHasil({ untuk: src, alamat: null, gagal: true });
  }, [src]);

  return { sumber, gagal, tandaiGagal };
}
