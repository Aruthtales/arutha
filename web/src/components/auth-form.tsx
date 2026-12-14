"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from "react";
import { useKurangGerak } from "@/hooks/use-kurang-gerak";
import { api, ApiError } from "@/lib/api-client";
import { NATIVE } from "@/lib/platform";
import { masukGoogleNative } from "@/lib/google-native";
import {
  KELAS_INPUT_AUTH,
  KELAS_KARTU_AUTH,
  KELAS_TOMBOL_GARIS_AUTH,
  KELAS_TOMBOL_UTAMA_AUTH,
  KepalaAuth,
  KotakGalatAuth,
} from "./auth-ui";
import { GoogleButton } from "./google-button";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { PemilihTanggalLahir } from "./ui/pemilih-tanggal-lahir";

type Mode = "login" | "register";

interface FieldErrors {
  name?: string;
  email?: string;
  birthDate?: string;
  password?: string;
}

/** Alamat & judul dokumen tiap mode — dipakai saat berpindah tanpa muat ulang. */
const HALAMAN: Record<Mode, { jalur: string; judul: string }> = {
  login: { jalur: "/login", judul: "Masuk · Arutha" },
  register: { jalur: "/register", judul: "Daftar · Arutha" },
};


/** Batas tanggal lahir untuk validasi: hari ini (panel pemilih juga membatasinya). */
function hariIni() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Formulir masuk & daftar. Token disimpan di cookie httpOnly oleh server.
 *
 * Saat mendaftar, nama panggilan dan tanggal lahir diminta sekaligus supaya
 * pengguna yang tidak memakai Google bisa langsung dibawa ke 10 pertanyaan
 * perkenalan tanpa menanyakan dua data itu lagi.
 *
 * Masuk dan daftar memakai satu kartu yang sama. Berpindah di antara keduanya
 * TIDAK memuat ulang halaman: yang berganti hanya bagian isinya, dengan animasi
 * masuk yang halus, lalu alamat di bilah peramban diperbarui lewat
 * `history.pushState` supaya tautan `/login` dan `/register` tetap benar dan
 * tombol kembali peramban tetap bekerja. Karena tidak ada pemuatan ulang, email
 * dan kata sandi yang sudah diketik tidak hilang saat berpindah.
 */
export function AuthForm({ awal }: { awal: Mode }) {
  const router = useRouter();
  /* Parameter `next` dibaca dari URL di klien setelah mount, BUKAN
     useSearchParams: hook itu memaksa seluruh formulir menunggu JavaScript
     (Suspense fallback kosong) sehingga teks kartu jadi LCP yang terlambat.
     Dengan cara ini formulir ter-render server dan langsung terbaca. */
  const nextPath = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("next") ?? "/dashboard",
    () => "/dashboard",
  );
  const kurangiGerak = useKurangGerak();

  const [mode, setMode] = useState<Mode>(awal);
  /* Arah geser transisi: 1 = maju ke daftar, -1 = mundur ke masuk. */
  const [arah, setArah] = useState(1);
  const kepalaRef = useRef<HTMLDivElement>(null);
  const [pernahPindah, setPernahPindah] = useState(false);
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  /**
   * Pindah antara masuk dan daftar tanpa memuat ulang halaman.
   *
   * Alamatnya diperbarui lewat `history.pushState`, bukan `router.push`, supaya
   * React tidak memasang ulang komponen ini — isian yang sudah diketik tetap ada
   * dan animasinya tidak terputus.
   */
  function pindahMode(ke: Mode) {
    if (ke === mode) return;
    setPernahPindah(true);
    setArah(ke === "register" ? 1 : -1);
    setMode(ke);
    setFieldErrors({});
    setFormError(null);
    const { jalur, judul } = HALAMAN[ke];
    window.history.pushState(null, "", jalur);
    document.title = judul;
  }

  /* Setelah berpindah mode, fokus mendarat di kepala formulir baru — bukan
     hilang ke body, dan bukan memaksa keyboard HP terbuka seperti bila
     fokus dilempar ke kolom isian. Render pertama tidak disentuh. */
  useEffect(() => {
    if (!pernahPindah) return;
    const t = window.setTimeout(
      () => kepalaRef.current?.focus({ preventScroll: true }),
      kurangiGerak ? 0 : 380,
    );
    return () => window.clearTimeout(t);
  }, [mode, kurangiGerak, pernahPindah]);

  /**
   * Antar pengguna ke tempat yang tepat setelah masuk.
   *
   * Pengguna yang belum melewati alur perkenalan (belum mengisi nama, tanggal
   * lahir, dan 10 pertanyaan) selalu diantar ke `/onboarding` lebih dulu.
   */
  function arahkanSetelahMasuk(user: { onboarded?: boolean }) {
    if (user.onboarded === false) {
      router.replace("/onboarding");
    } else {
      const target =
        nextPath.startsWith("/") && !nextPath.startsWith("//") && !nextPath.startsWith("/\\")
          ? nextPath
          : "/dashboard";
      router.replace(target);
    }
    router.refresh();
  }

  function validate(): boolean {
    const errors: FieldErrors = {};
    if (mode === "register") {
      const bersih = nama.trim();
      if (bersih.length < 2) {
        errors.name = "Nama minimal 2 karakter.";
      } else if (bersih.length > 60) {
        errors.name = "Nama maksimal 60 karakter.";
      }
      if (!birthDate) {
        errors.birthDate = "Tanggal lahir wajib diisi untuk membaca rasi bintangmu.";
      } else if (birthDate > hariIni()) {
        errors.birthDate = "Tanggal lahir tidak boleh melewati hari ini.";
      }
    }
    if (!email.includes("@") || email.trim().length < 5) {
      errors.email = "Masukkan alamat email yang valid.";
    }
    if (password.length < 6) {
      errors.password = "Password minimal 6 karakter.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const hasil =
        mode === "register"
          ? await api.register({
              name: nama.trim(),
              email: email.trim(),
              password,
              birth_date: birthDate,
            })
          : await api.login({ email: email.trim(), password });
      arahkanSetelahMasuk(hasil.user);
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : "Terjadi kesalahan. Coba lagi sebentar lagi.",
      );
      setLoading(false);
    }
  }

  /** Dipanggil Google Identity Services setelah pengguna memilih akunnya. */
  async function handleGoogle(credential: string) {
    setFormError(null);
    setGoogleLoading(true);
    try {
      const hasil = await api.googleLogin(credential);
      arahkanSetelahMasuk(hasil.user);
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : "Gagal masuk dengan Google. Coba lagi.",
      );
      setGoogleLoading(false);
    }
  }

  // Di Android tombol Google digambar sendiri (bukan iframe Google) dan
  // memakai Credential Manager lewat plugin native.
  async function handleGoogleNative() {
    setFormError(null);
    setGoogleLoading(true);
    try {
      await handleGoogle(await masukGoogleNative());
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Gagal masuk dengan Google. Coba lagi.",
      );
      setGoogleLoading(false);
    }
  }

  const daftar = mode === "register";

  return (
    <div className={`${KELAS_KARTU_AUTH} anim-rise`}>

      {/* Bagian yang berganti saat berpindah masuk ↔ daftar. Kuncinya `mode`
          supaya React memasang ulang bagian ini dan animasi berjalan sekali;
          sisa kartunya tetap, jadi tidak ada kedipan.

          `AnimatePresence mode="wait"` menahan isi lama sampai animasinya selesai
          — tanpa itu isi lama hilang seketika dan yang terasa hanya konten baru
          muncul, bukan berpindah. Gesernya sadar arah (ke daftar maju dari
          kanan, ke masuk mundur dari kiri) dan pembungkus `layout` menganimasikan
          perubahan tinggi kartu, jadi eyebrow, judul, kolom, dan tombol utama
          berpindah sebagai satu kesatuan tanpa lompatan. */}
      <div className="relative">
        <div
          key={mode}
          className={pernahPindah && !kurangiGerak ? "anim-auth-geser" : undefined}
          style={{ "--arah-auth": arah } as CSSProperties}
        >
        <div ref={kepalaRef} tabIndex={-1} className="outline-none">
          <KepalaAuth
            eyebrow={daftar ? "Karakter baru" : "Selamat datang kembali"}
            judul={daftar ? "Buat Karakter Baru" : "Masuk ke Arutha"}
          />
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 space-y-2.5 sm:mt-4 sm:space-y-3" noValidate>
          {daftar ? (
            <div className="grid gap-2.5 min-[360px]:grid-cols-2 sm:gap-3">
              <Input
                label="Nama panggilan"
                className={KELAS_INPUT_AUTH}
                name="name"
                autoComplete="name"
                placeholder="mis. Rangga"
                maxLength={60}
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                error={fieldErrors.name}
              />
              <PemilihTanggalLahir
                label="Tanggal lahir"
                className={`${KELAS_INPUT_AUTH} px-2.5`}
                name="birth_date"
                value={birthDate}
                onChange={setBirthDate}
                error={fieldErrors.birthDate}
              />
            </div>
          ) : null}

          <Input
            label="Email"
            className={KELAS_INPUT_AUTH}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
          />

          <Input
            label="Password"
            className={KELAS_INPUT_AUTH}
            name="password"
            type="password"
            autoComplete={daftar ? "new-password" : "current-password"}
            placeholder="minimal 6 karakter"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
          />

          {!daftar ? (
            <div className="-my-2 flex justify-end">
              <Link
                href="/forgot-password"
                className="-mr-1 inline-flex min-h-11 items-center px-1 text-xs text-mist transition hover:text-gading hover:underline decoration-white/25 underline-offset-4"
              >
                Lupa kata sandi?
              </Link>
            </div>
          ) : null}

          {formError ? <KotakGalatAuth>{formError}</KotakGalatAuth> : null}

          <Button
            type="submit"
            size="lg"
            loading={loading}
            className={KELAS_TOMBOL_UTAMA_AUTH}
          >
            {daftar ? "Daftar & mulai" : "Masuk"}
          </Button>
        </form>
        </div>
      </div>

      {/* Google hanya ada di web: Google menolak alur masuk di dalam WebView,
          jadi di Android seluruh blok ini disembunyikan — bukan hanya tombolnya.
          Membiarkan garis "atau" dan keterangan Google tanpa tombolnya membuat
          halaman terlihat rusak. */}
      {NATIVE ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          loading={googleLoading}
          onClick={handleGoogleNative}
          className={`mt-4 ${KELAS_TOMBOL_GARIS_AUTH}`}
        >
          Lanjutkan dengan Google
        </Button>
      ) : (
        <>
          <div className="my-3 flex items-center gap-3 sm:my-3.5">
            <span className="h-px flex-1 bg-white/10" aria-hidden />
            <span className="text-xs text-redup">atau</span>
            <span className="h-px flex-1 bg-white/10" aria-hidden />
          </div>

          <GoogleButton onCredential={handleGoogle} teks={daftar ? "signup_with" : "continue_with"} />
          {googleLoading ? (
            <p className="mt-2 text-center text-xs text-mist">Menghubungkan ke Google…</p>
          ) : (
            <p className="mt-2 text-center text-[11px] leading-relaxed text-redup">
              Hanya nama dan emailmu yang diterima Arutha, bukan kata sandimu.
            </p>
          )}
        </>
      )}

      {/* Garis rambut memisahkan pintu masuk dari pintu masuk yang lain.
          Tetap di luar blok animasi: yang berpindah isi formnya, bukan pintunya. */}
      <div className="mt-3 border-t border-white/10 pt-1 text-center text-sm text-mist">
        <span key={mode} className="anim-fade inline-block">
            {daftar ? "Sudah punya akun?" : "Belum punya akun?"}
        </span>{" "}
        <button
          type="button"
          onClick={() => pindahMode(daftar ? "login" : "register")}
          className="inline-flex min-h-11 items-center px-1 font-semibold text-arcana-lembut transition hover:text-arcana-lembut hover:underline underline-offset-4"
        >
          {daftar ? "Masuk di sini" : "Daftar sekarang"}
        </button>
      </div>
    </div>
  );
}
