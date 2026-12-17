import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import type { ReactNode } from "react";
import { LayarPembukaNative } from "@/components/layar-pembuka-native";
import { PembukaArutha } from "@/components/pembuka-arutha";
import { NATIVE } from "@/lib/platform";
import "./globals.css";

/**
 * Tipografi Arutha — dua font, dua tugas yang jelas:
 *
 * - **Poppins** untuk seluruh antarmuka. Bentuk hurufnya bersih dan angkanya
 *   mudah dibedakan — penting karena halaman ini penuh angka (XP, level, lima
 *   dimensi).
 * Beranda dan halaman auth memakai Cormorant Garamond + Plus Jakarta
 * Sans dari `lib/fonts.ts`, dimuat hanya di halaman itu.
 * Poppins tidak di-preload: landing tidak memakainya, dan halaman dalam
 * tetap memuatnya saat benar-benar dirender teks antarmuka.
 *
 * Berkasnya dihosting sendiri oleh Next.js (tidak ada permintaan ke server
 * Google saat halaman dibuka), sehingga halaman tetap cepat dan tampil sama
 * walau perangkat sedang tanpa jaringan.
 */
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "900"],
  variable: "--font-poppins",
  display: "swap",
  preload: false,
});

const SITE_URL = "https://arutha.aruthtales.my.id";
const SITE_DESCRIPTION =
  "Arutha mengubah hidup nyata menjadi permainan RPG: lima dimensi kehidupan (JIWA, RAGA, HARTA, ILMU, KARMA), misi harian, level, XP, streak, dan pendamping AI pribadi.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Arutha — RPG Pengembangan Diri",
    template: "%s · Arutha",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Arutha",
  keywords: [
    "Arutha",
    "pengembangan diri",
    "RPG",
    "misi harian",
    "produktivitas",
    "gamifikasi",
    "habit tracker",
    "pendamping AI",
  ],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: SITE_URL,
    siteName: "Arutha",
    title: "Arutha — RPG Pengembangan Diri",
    description: SITE_DESCRIPTION,
    images: [{ url: "/logo/arutha-gelap.png", alt: "Logo Arutha" }],
  },
  twitter: {
    card: "summary",
    title: "Arutha — RPG Pengembangan Diri",
    description: SITE_DESCRIPTION,
    images: ["/logo/arutha-gelap.png"],
  },
};

/** Structured data: memberi tahu Google ini aplikasi apa dan milik siapa. */
const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Arutha",
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Web, Android",
  inLanguage: "id",
  offers: { "@type": "Offer", price: "0", priceCurrency: "IDR" },
  author: {
    "@type": "Person",
    name: "Ibnu Hambal Al Bantani Rch",
    url: "https://rchibnu.aruthtales.my.id",
  },
};

export const viewport: Viewport = {
  themeColor: "#14122a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Variabel font ditempel di <html>, bukan <body>: tema Tailwind membacanya
    // dari `:root`, jadi kalau ditempel di <body> nilainya belum ada saat tema
    // dihitung dan seluruh halaman kembali ke font bawaan peramban.
    <html
      lang="id"
      className={poppins.variable}
    >
      <body className="min-h-dvh antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
        {/* Layar pembuka hanya untuk aplikasi Android: gerbangnya konstanta
            build, jadi di web placeholdernya tidak dirender dan pengendali
            kecilnya langsung berhenti tanpa mengunduh apa pun. */}
        {NATIVE ? <PembukaArutha /> : null}
        <LayarPembukaNative />
        {children}
      </body>
    </html>
  );
}
