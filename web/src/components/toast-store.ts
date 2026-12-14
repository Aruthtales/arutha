"use client";

import { create } from "zustand";

export type ToastKind = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  desc?: string;
  /** Lama tampil (ms). Kosong = bawaan menurut jenisnya. */
  durasiMs?: number;
}

interface ToastStore {
  items: ToastItem[];
  push: (toast: Omit<ToastItem, "id">) => void;
  dismiss: (id: number) => void;
}

let seq = 0;

/**
 * Store notifikasi ringan (mis. "Misi selesai · +50 XP").
 *
 * Dipisah dari komponen tampilannya (`toast.tsx`, yang memakai
 * framer-motion) supaya halaman yang tidak pernah menampilkan toast —
 * terutama landing — tidak ikut memuat framer-motion hanya karena
 * `Providers` memasang Toaster di seluruh aplikasi.
 */
export const useToast = create<ToastStore>((set) => ({
  items: [],
  push: (toast) => {
    const id = ++seq;
    // Paling banyak tiga sekaligus: di ponsel toast kini menempel di atas,
    // jadi tumpukan panjang akan menutupi isi halaman terlalu lama. Yang
    // tertua dilepas lebih dulu; galat diberi waktu baca lebih panjang
    // daripada kabar baik, tetapi tetap tidak menggantung di layar.
    set((state) => ({ items: [...state.items, { ...toast, id }].slice(-3) }));
    const durasi = toast.durasiMs ?? (toast.kind === "error" ? 4500 : 3000);
    setTimeout(
      () => set((state) => ({ items: state.items.filter((t) => t.id !== id) })),
      durasi,
    );
  },
  dismiss: (id) => set((state) => ({ items: state.items.filter((t) => t.id !== id) })),
}));
