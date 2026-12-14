import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NativeGate } from "@/components/native-gate";
import { Providers } from "@/components/providers";
import { OnboardingNative } from "@/components/onboarding/onboarding-native";
import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { fetchMe } from "@/lib/api-server";
import { NATIVE } from "@/lib/platform";

export const metadata: Metadata = { title: "Perkenalan" };

/**
 * Halaman perkenalan: tentang dirimu → 10 pertanyaan → analisis AI → hasil.
 *
 * - **Web**: data pengguna diambil di server; pengguna yang sudah kenalan
 *   langsung diantar ke dasbor supaya tidak mengulang. Nama & tanggal lahir
 *   yang sudah terisi (dari pendaftaran email atau Google) ikut dikirim supaya
 *   langkah pertama dilewati dan pengguna langsung masuk ke pertanyaan.
 * - **Android**: sesi diperiksa di perangkat (tidak ada server Next).
 */
export default async function OnboardingPage() {
  if (NATIVE) {
    // NativeGate memakai React Query, jadi wajib di dalam Providers —
    // sama seperti layout (app). Tanpa ini ekspor statis Android gagal
    // saat prerender halaman ini.
    return (
      <Providers>
        <NativeGate>
          <OnboardingNative />
        </NativeGate>
      </Providers>
    );
  }

  const me = await fetchMe();
  if (!me) redirect("/login");
  if (me.onboarded) redirect("/dashboard");

  return <OnboardingFlow namaAwal={me.name ?? ""} lahirAwal={me.birth_date ?? ""} />;
}
