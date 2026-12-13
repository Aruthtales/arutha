import { SkeletonPendamping } from "@/components/ui/skeleton-halaman";

/**
 * Kerangka seketika saat berpindah ke halaman ini, selagi data aslinya
 * disiapkan server. Tanpa berkas ini ketukan tab tidak mengubah layar
 * sampai halaman selesai, dan rute dinamis tidak di-prefetch.
 */
export default function Loading() {
  return <SkeletonPendamping label="Memuat pendamping…" />;
}
