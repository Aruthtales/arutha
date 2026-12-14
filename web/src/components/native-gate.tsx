"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { meKey } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { tandaiPembukaSiap } from "@/lib/pembuka";
import { ambilAccessToken, ambilRefreshToken } from "@/lib/token-store";
import type { Me } from "@/lib/types";
import { MeProvider } from "./me-provider";
import { IsiPembukaArutha } from "./pembuka-arutha";

/**
 * Layar tunggu gerbang sesi: tampilan yang SAMA PERSIS dengan layar
 * pembuka awal (isi yang sama, bidang indigo polos yang sama), supaya
 * menunggu data pengguna tidak terasa sebagai layar pembuka kedua.
 * Biasanya ia bahkan tidak sempat terlihat: overlay pembuka di layout
 * akar bertahan sampai gerbang ini memberi sinyal siap.
 */
function Menyiapkan() {
  return (
    <div
      role="status"
      aria-label="Memuat Arutha"
      className="grid min-h-dvh place-items-center px-6"
      style={{ backgroundColor: "#14122a" }}
    >
      <IsiPembukaArutha />
    </div>
  );
}

/**
 * Hasil pemeriksaan sesi gerbang awal, diserahkan sekali ke `NativeGate`
 * di halaman tujuan supaya `/me` tidak diminta dua kali berturut-turut
 * (gerbang awal → dasbor) dan layar pembuka bisa hilang lebih cepat.
 * Sekali pakai: sesudah diambil, gerbang berikutnya selalu meminta segar,
 * jadi data pengguna lama tidak pernah bocor ke sesi berikutnya.
 */
let janjiMeAwal: Promise<Me> | null = null;

function periksaSesiAwal(): Promise<Me> {
  janjiMeAwal ??= api.me();
  return janjiMeAwal;
}

function ambilMeUntukGerbang(): Promise<Me> {
  const janji = janjiMeAwal;
  janjiMeAwal = null;
  return janji ?? api.me();
}

/**
 * Gerbang halaman untuk aplikasi Android.
 *
 * Di web, halaman dilindungi oleh proksi Next + cookie httpOnly. Di Android
 * tidak ada server yang menjalankan proksi itu, sehingga pemeriksaan sesi
 * dilakukan di perangkat: ambil `/me`; bila gagal (token tidak ada/kedaluwarsa),
 * pengguna diarahkan ke halaman masuk. Begitu data tiba, layar pembuka
 * diberi sinyal siap dan memudar membuka halaman ini.
 */
export function NativeGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { data, isError } = useQuery({
    queryKey: meKey,
    queryFn: ambilMeUntukGerbang,
    retry: false,
    staleTime: 0,
  });

  useEffect(() => {
    if (isError) router.replace("/login");
  }, [isError, router]);

  useEffect(() => {
    if (data) tandaiPembukaSiap();
  }, [data]);

  if (!data) return <Menyiapkan />;

  return <MeProvider me={data}>{children}</MeProvider>;
}

/**
 * Gerbang awal aplikasi Android di `/`: landing TIDAK ditampilkan di
 * aplikasi. Ada sesi → langsung dasbor; tidak ada sesi → langsung masuk.
 * Selama pemeriksaan, yang terlihat hanya layar pembuka tunggal di layout
 * akar; ia memudar membuka halaman tujuannya (dasbor lewat sinyal
 * `NativeGate`, halaman masuk lewat `SinyalPembukaSiap`).
 *
 * Sengaja TIDAK memakai React Query: komponen ini dimuat di `/`, yang di
 * web adalah landing tanpa `Providers` (QueryClient) demi performa.
 * Memakai `useQuery` di sini membuat seluruh halaman jatuh ke error
 * boundary ("This page couldn't load") di aplikasi Android.
 *
 * Tanpa token tersimpan sama sekali, jawabannya sudah pasti "belum masuk":
 * langsung ke halaman masuk tanpa menunggu jaringan (dan tanpa membangunkan
 * backend yang tidur hanya untuk menerima 401).
 */
export function GerbangAwalNative() {
  const router = useRouter();

  useEffect(() => {
    let hidup = true;
    (async () => {
      const [akses, segar] = await Promise.all([ambilAccessToken(), ambilRefreshToken()]);
      if (!hidup) return;
      if (!akses && !segar) {
        router.replace("/login");
        return;
      }
      try {
        await periksaSesiAwal();
        if (hidup) router.replace("/dashboard");
      } catch {
        // Sesi tidak berlaku lagi: buang janji gagalnya supaya gerbang
        // berikutnya tidak mewarisi kegagalan ini, lalu ke halaman masuk.
        janjiMeAwal = null;
        if (hidup) router.replace("/login");
      }
    })();
    return () => {
      hidup = false;
    };
  }, [router]);

  return null;
}
