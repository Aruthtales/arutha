"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useToast, type ToastKind } from "./toast-store";

export { useToast } from "./toast-store";

const ICONS = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
} as const;

/**
 * Nada toast: permukaan GADING terang, bukan panel indigo lagi.
 *
 * Kanvas aplikasi indigo gelap (#14122a) dan panelnya hanya satu-dua tingkat
 * lebih terang, jadi toast lama (`bg-surface2`) menyatu dengan latar dan
 * mudah terlewat — apalagi di ponsel ia menempel di bawah menutupi bilah
 * menu. Permukaan gading (`white` di token tema) membalik kontrasnya:
 * toast langsung terbaca sebagai lapisan di atas halaman, teks indigo tua
 * di atasnya jauh melewati syarat kontras, dan jenisnya dibedakan lingkaran
 * ikon + garis tepi kiri, bukan hanya warna teks kecil.
 */
const TONES: Record<ToastKind, { tepi: string; lingkaran: string }> = {
  success: { tepi: "border-l-aurum", lingkaran: "bg-arcana-kuat text-white" },
  error: { tepi: "border-l-bahaya", lingkaran: "bg-bahaya text-void" },
  info: { tepi: "border-l-ilmu", lingkaran: "bg-ilmu text-void" },
};

export function Toaster() {
  const items = useToast((s) => s.items);
  const dismiss = useToast((s) => s.dismiss);

  return (
    // Ponsel (< md, sama dengan ambang bilah menu bawah): toast di ATAS,
    // tepat di bawah bilah atas aplikasi (tingginya ±76 px = 4.75rem) plus
    // `safe-area-inset-top` supaya tidak menabrak status bar/notch, dan
    // tidak lagi menutupi menu bawah. Di desktop tetap di pojok kanan
    // bawah seperti kebiasaan aplikasi desktop.
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.75rem)] z-[100] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:top-auto md:right-6 md:bottom-6 md:items-end md:px-0">
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const Icon = ICONS[item.kind];
          const nada = TONES[item.kind];
          return (
            <motion.div
              key={item.id}
              layout
              role={item.kind === "error" ? "alert" : "status"}
              aria-live={item.kind === "error" ? "assertive" : "polite"}
              initial={{ opacity: 0, y: -14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-void/10 border-l-4 bg-white p-3.5 text-void shadow-[0_18px_44px_rgba(6,4,18,0.45)] md:max-w-sm ${nada.tepi}`}
            >
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${nada.lingkaran}`}
                aria-hidden
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm leading-snug font-semibold text-void">{item.title}</p>
                {item.desc ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-void/70">{item.desc}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => dismiss(item.id)}
                className="-m-1 shrink-0 rounded-md p-2 text-void/55 transition hover:bg-void/10 hover:text-void"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
