import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";

/**
 * Font khusus landing dan halaman auth.
 *
 * Sengaja TIDAK dimuat di root layout: halaman dalam memakai Poppins, dan
 * memuat kedua font ini di root membuat peramban mem-preload berkas yang
 * tidak dipakai di setiap halaman dalam (peringatan "preloaded but not
 * used" di konsol). Variabelnya ditempel di wadah landing/auth saja
 * (`kelasFontLanding`), sehingga preload hanya terjadi di halaman yang
 * benar-benar merender teksnya.
 *
 * Bobot dipangkas ke yang benar-benar dipakai: Cormorant 600 (normal +
 * italic untuk penekanan judul landing), Jakarta 400/600/700/800.
 */
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

/** Kelas variabel font untuk wadah terluar landing dan halaman auth. */
export const kelasFontLanding = `${cormorant.variable} ${jakarta.variable}`;
