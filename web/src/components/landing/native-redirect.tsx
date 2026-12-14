"use client";

import { useEffect, useState, type ComponentType } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Gerbang awal khusus Android di `/`, dimuat malas.
 *
 * Di aplikasi, `/` bukan landing: gerbang ini memeriksa sesi di balik
 * layar pembuka tunggal lalu mengantar langsung ke dasbor (ada sesi) atau
 * halaman masuk (tidak ada sesi). Landing hanya untuk web.
 *
 * Di web komponen ini tidak pernah menjalankan apa pun dan chunk-nya
 * (React Query, klien API lewat `native-gate`) tidak ikut terunduh di
 * landing — impor manual di dalam efek, bukan next/dynamic, supaya tidak
 * ada preload chunk yang tidak dipakai.
 */
export function NativeRedirect() {
  const [Gerbang, setGerbang] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!NATIVE) return;
    let hidup = true;
    import("@/components/native-gate").then((m) => {
      if (hidup) setGerbang(() => m.GerbangAwalNative);
    });
    return () => {
      hidup = false;
    };
  }, []);
  return Gerbang ? <Gerbang /> : null;
}
