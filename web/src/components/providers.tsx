"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { TombolKembaliAndroid } from "./tombol-kembali-android";
import { useToast } from "./toast-store";

/**
 * Tampilan toast (framer-motion) dimuat malas dan hanya saat toast pertama
 * muncul. Landing tidak pernah menampilkan toast, jadi bundle awalnya
 * tidak perlu membawa framer-motion hanya untuk Toaster yang kosong.
 */
function ToasterMalas() {
  const ada = useToast((s) => s.items.length > 0);
  const [Toaster, setToaster] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!ada || Toaster) return;
    let hidup = true;
    import("./toast").then((m) => {
      if (hidup) setToaster(() => m.Toaster);
    });
    return () => {
      hidup = false;
    };
  }, [ada, Toaster]);
  return ada && Toaster ? <Toaster /> : null;
}

/** Penyedia React Query untuk seluruh aplikasi. */
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      {children}
      {/* Khusus Android: tombol kembali bertahap. Di browser tidak
          memasang penangan apa pun. */}
      <TombolKembaliAndroid />
      <ToasterMalas />
    </QueryClientProvider>
  );
}
