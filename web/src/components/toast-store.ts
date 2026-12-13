"use client";

import { create } from "zustand";

export type ToastKind = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  desc?: string;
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
    set((state) => ({ items: [...state.items, { ...toast, id }] }));
    setTimeout(() => set((state) => ({ items: state.items.filter((t) => t.id !== id) })), 4000);
  },
  dismiss: (id) => set((state) => ({ items: state.items.filter((t) => t.id !== id) })),
}));
