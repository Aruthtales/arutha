import { cn } from "@/lib/utils";

/**
 * Kerangka halaman yang tampil seketika saat berpindah tab.
 *
 * Halaman dalam Arutha dirender di server dengan data dari backend, jadi
 * tanpa kerangka ini ketukan tab tidak mengubah apa pun di layar sampai
 * seluruh halaman selesai disiapkan — terasa seperti aplikasi macet,
 * apalagi bila backend sedang bangun dari tidur. Kerangka ini juga yang
 * membuat Next.js mau mem-prefetch rute dinamis: tanpa batas loading,
 * prefetch rute dinamis dilewati sama sekali.
 *
 * Bentuknya meniru tata letak halaman tujuannya secara kasar (judul,
 * kartu ringkasan, daftar) supaya isi asli yang menyusul tidak membuat
 * halaman melompat. Ini penanda memuat, bukan data: tidak ada angka atau
 * teks isi di dalamnya.
 */
function Blok({ className }: { className?: string }) {
  return <div className={cn("rounded-2xl bg-white/[0.06] motion-safe:animate-pulse", className)} />;
}

function Kerangka({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div data-loading-skeleton role="status" aria-busy="true" aria-label={label} className="space-y-4">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Dasbor & Karakter: kartu ringkasan besar lalu petak angka. */
export function SkeletonRingkasan({ label }: { label: string }) {
  return (
    <Kerangka label={label}>
      <Blok className="h-8 w-44" />
      <Blok className="h-44 w-full" />
      <div className="grid grid-cols-2 gap-3">
        <Blok className="h-24" />
        <Blok className="h-24" />
        <Blok className="h-24" />
        <Blok className="h-24" />
      </div>
      <Blok className="h-36 w-full" />
    </Kerangka>
  );
}

/** Misi, Codex, Kotak surat, Bakat: judul, saringan, daftar kartu. */
export function SkeletonDaftar({ label }: { label: string }) {
  return (
    <Kerangka label={label}>
      <Blok className="h-8 w-36" />
      <Blok className="h-4 w-64 max-w-full" />
      <Blok className="h-11 w-full" />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Blok key={i} className="h-28" />
        ))}
      </div>
    </Kerangka>
  );
}

/** Pendamping: kepala ruang obrolan, gelembung kiri-kanan, kotak tulis. */
export function SkeletonPendamping({ label }: { label: string }) {
  return (
    <div
      data-loading-skeleton
      role="status"
      aria-busy="true"
      aria-label={label}
      className="mx-auto flex h-dvh w-full max-w-3xl flex-col"
    >
      <span className="sr-only">{label}</span>
      <div className="flex items-center gap-2 border-b border-line/60 px-3 py-2.5 sm:px-4">
        <Blok className="h-11 w-11 rounded-full" />
        <Blok className="h-10 w-10 rounded-full" />
        <Blok className="h-5 w-32" />
      </div>
      <div className="flex-1 space-y-2.5 px-3 py-4 sm:px-4">
        <Blok className="h-16 w-3/4 rounded-3xl rounded-bl-md" />
        <Blok className="ml-auto h-12 w-2/3 rounded-3xl rounded-br-md" />
        <Blok className="h-20 w-3/4 rounded-3xl rounded-bl-md" />
      </div>
      <div className="border-t border-line/60 px-3 py-2.5 sm:px-4">
        <Blok className="h-11 w-full rounded-3xl" />
      </div>
    </div>
  );
}

/** Pengaturan: deretan baris pengaturan. */
export function SkeletonBaris({ label }: { label: string }) {
  return (
    <Kerangka label={label}>
      <Blok className="h-8 w-40" />
      {Array.from({ length: 5 }, (_, i) => (
        <Blok key={i} className="h-16 w-full" />
      ))}
    </Kerangka>
  );
}
