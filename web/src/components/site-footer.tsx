import Link from "next/link";

import { kunciHariJakarta } from "@/lib/waktu";

import { WordmarkArutha } from "./wordmark-arutha";

const JELAJAHI = [
  { href: "/#dimensi", label: "Lima dimensi" },
  { href: "/#quest", label: "Quest harian" },
  { href: "/#cara", label: "Cara kerja" },
  { href: "/codex", label: "Codex" },
];

const MASUK = [
  { href: "/login", label: "Masuk" },
  { href: "/register", label: "Buat akun" },
  { href: "/dashboard", label: "Dashboard" },
];

/**
 * Footer halaman publik.
 *
 * Di layar sempit kolomnya sengaja tetap dua — bukan satu — supaya lebar layar
 * terpakai penuh dan tidak menyisakan ruang kosong di sebelah kanan. Di layar
 * lebar susunannya melebar menjadi empat kolom.
 */
export function SiteFooter() {
  // Tahun menurut Jakarta, sama antara render server (UTC) dan klien (WIB).
  const tahun = kunciHariJakarta(new Date()).slice(0, 4);

  return (
    <footer className="relative z-10 border-t border-line bg-void">
      <div className="mx-auto w-full max-w-[1216px] px-5 py-10 sm:px-8 sm:py-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-12 lg:gap-x-8">
          <div className="col-span-2 lg:col-span-6">
            <Link prefetch={false} href="/" className="inline-flex items-center gap-2.5">
              <WordmarkArutha className="text-[23px]" />
            </Link>
            <p className="mt-3.5 max-w-sm text-[13px] leading-relaxed text-mist">
              Arutha mengubah target hidupmu menjadi misi kecil yang jelas. Kerjakan sedikit setiap
              hari, lihat lima dimensi kehidupanmu tumbuh.
            </p>
          </div>

          <nav aria-labelledby="footer-jelajahi" className="lg:col-span-3">
            <h2
              id="footer-jelajahi"
              className="text-xs font-semibold tracking-wider text-white uppercase"
            >
              Jelajahi
            </h2>
            <ul className="mt-2.5 space-y-1 text-sm">
              {JELAJAHI.map((t) => (
                <li key={t.href}>
                  <Link prefetch={false} href={t.href} className="inline-flex min-h-8 items-center text-mist transition hover:text-white">
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/*
            Kolom kedua dibuat rata kanan di layar sempit saja: dengan begitu
            kedua sisi footer terisi dan tidak ada ruang kosong menganggur di
            kanan. Di layar lebar keduanya rata kiri seperti biasa.
          */}
          <nav aria-labelledby="footer-masuk" className="max-lg:text-right lg:col-span-3">
            <h2
              id="footer-masuk"
              className="text-xs font-semibold tracking-wider text-white uppercase"
            >
              Mulai
            </h2>
            <ul className="mt-2.5 space-y-1 text-sm">
              {MASUK.map((t) => (
                <li key={t.href}>
                  <Link prefetch={false} href={t.href} className="inline-flex min-h-8 items-center text-mist transition hover:text-white">
                    {t.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-9 flex flex-row items-center justify-between gap-3 border-t border-line pt-6 text-xs text-mist">
          <p>© {tahun} Arutha</p>
          <p>Dibuat oleh aruthtale</p>
        </div>
      </div>
    </footer>
  );
}
