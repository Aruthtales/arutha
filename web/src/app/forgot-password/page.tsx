import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export const metadata: Metadata = {
  title: "Lupa Kata Sandi — Arutha",
  description: "Pemulihan kata sandi akun Arutha",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="h-[360px]" aria-hidden />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
