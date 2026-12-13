"use client";

import { useEffect, useState, type ComponentType } from "react";
import { NATIVE } from "@/lib/platform";

/**
 * Pengantar ke dashboard khusus Android, dimuat malas.
 *
 * Di web komponen ini tidak pernah dirender dan chunk-nya (framer-motion,
 * React Query, klien API lewat `native-gate`) tidak ikut terunduh di
 * landing — impor manual di dalam efek, bukan next/dynamic, supaya tidak
 * ada preload chunk yang tidak dipakai. Di Android ia dimuat seperti biasa
 * dan mengantar pengguna yang sudah punya sesi langsung ke aplikasi.
 */
export function NativeRedirect() {
  const [Arahkan, setArahkan] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!NATIVE) return;
    let hidup = true;
    import("@/components/native-gate").then((m) => {
      if (hidup) setArahkan(() => m.ArahkanKeDashboard);
    });
    return () => {
      hidup = false;
    };
  }, []);
  return Arahkan ? <Arahkan /> : null;
}
