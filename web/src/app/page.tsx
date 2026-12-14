import Link from "next/link";

import { CharacterCard } from "@/components/landing/character-card";
import { LandingBackground } from "@/components/landing/landing-background";
import dynamic from "next/dynamic";

/* Section di bawah lipatan pertama dimuat sebagai chunk terpisah supaya JS
   awal landing fokus ke hero; isinya tetap ter-render server (SSR) jadi
   tidak ada kedipan atau pergeseran layout. */
const DimensionsSection = dynamic(() =>
  import("@/components/landing/landing-sections").then((m) => m.DimensionsSection),
);
const StepsSection = dynamic(() =>
  import("@/components/landing/landing-sections").then((m) => m.StepsSection),
);
const QuestSection = dynamic(() =>
  import("@/components/landing/landing-sections").then((m) => m.QuestSection),
);
import { LandingNav, LandingScroll, WordmarkHero } from "@/components/landing/landing-chrome";
import { LogoArutha } from "@/components/logo-arutha";
import { kelasFontLanding } from "@/lib/fonts";
import { NativeRedirect } from "@/components/landing/native-redirect";
import { SiteFooter } from "@/components/site-footer";
import { fetchMe } from "@/lib/api-server";
import { NATIVE } from "@/lib/platform";
import "@/components/landing/landing.css";

/**
 * Halaman perkenalan Arutha — port desain preview artifact
 * `arutha-landing-redesign`: latar bintang canvas 2D, kartu karakter dengan
 * radar pentagon, 5 dimensi, tarot CSS/SVG, dan runway scroll
 * otomatis di HP. Logika lama dipertahankan: status login, gerbang native,
 * SiteFooter, dan tautan navigasi.
 */
export default async function Beranda() {
  // Aplikasi Android TIDAK memakai landing sebagai alur buka aplikasi:
  // `/` di sana hanya gerbang awal di balik layar pembuka tunggal — ada
  // sesi langsung dasbor, tidak ada sesi langsung halaman masuk, tanpa
  // mampir landing. Markup landing di bawah tidak dirender sama sekali
  // pada build native. Di web landing tampil seperti biasa.
  if (NATIVE) {
    return (
      <>
        <NativeRedirect />
        {/* Bidang indigo polos di bawah overlay pembuka, sewarna splash
            native: apa pun yang terjadi tidak ada kilat warna lain. */}
        <div aria-hidden className="min-h-dvh" style={{ backgroundColor: "#14122a" }} />
      </>
    );
  }

  const me = await fetchMe();
  const mulai = me ? "/dashboard" : "/register";

  return (
    <>
      <LandingScroll />
      <div className={`arutha-landing ${kelasFontLanding}`}>
        <LandingBackground />
        <div className="wrap">
          <LandingNav mulai={mulai} />

          <main>
          <header className="hero" id="atas">
            <div className="hero-copy reveal in">
              <WordmarkHero />
              <h1>
                Hidupmu, naik level di <em>lima dimensi</em> sekaligus.
              </h1>
              <p className="lede">
                Ubah kebiasaan harian jadi quest. Kumpulkan XP, naik level, dan seimbangkan{" "}
                <b>jiwa, raga, harta, ilmu, karma</b>.
              </p>
              <div className="cta-row">
                <Link prefetch={false} className="btn btn-primary" href={mulai}>
                  Buat Karakter Baru
                  <svg
                    width="17"
                    height="17"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </Link>
                <a className="btn btn-ghost" href="#dimensi">
                  Lihat 5 Dimensi
                </a>
              </div>
            </div>

            <CharacterCard />
          </header>

          <DimensionsSection />
          <StepsSection />
          <QuestSection />

          <section>
            <div className="glass final reveal">
              <LogoArutha className="h-[68px]" alt="Arutha" />
              <h2>Karaktermu sudah menunggu.</h2>
              <p>Satu quest kecil hari ini, satu level lebih dekat.</p>
              <div className="cta-row">
                <Link prefetch={false} className="btn btn-primary" href={mulai}>
                  Buat Karakter Baru
                </Link>
                <a className="btn btn-ghost" href="#dimensi">
                  Lihat 5 Dimensi
                </a>
              </div>
            </div>
          </section>
          </main>

        </div>

      </div>
      <SiteFooter />
    </>
  );
}
