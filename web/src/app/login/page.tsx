import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/auth-form";
import { SinyalPembukaSiap } from "@/components/layar-pembuka-native";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <AuthShell>
      {/* Di aplikasi Android, halaman ini adalah tujuan gerbang awal saat
          belum ada sesi: tandai siap supaya layar pembuka tunggal memudar
          membukanya. Di web sinyal ini tidak melakukan apa pun. */}
      <SinyalPembukaSiap />
      <AuthForm awal="login" />
    </AuthShell>
  );
}
