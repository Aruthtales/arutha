import type { MetadataRoute } from "next";

// Ekspor statis (Capacitor) mewajibkan rute metadata dinyatakan statis.
export const dynamic = "force-static";

const BASE = "https://arutha.aruthtales.my.id";

/**
 * Peta situs Arutha untuk mesin pencari. Hanya halaman publik yang
 * didaftarkan; area aplikasi (dashboard, quests, profil, pengaturan)
 * tetap tertutup lewat robots.txt dan memang butuh login.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: BASE, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/register`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];
}
