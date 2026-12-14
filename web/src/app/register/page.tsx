import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Daftar" };

export default function RegisterPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="h-[680px]" aria-hidden />}>
        <AuthForm awal="register" />
      </Suspense>
    </AuthShell>
  );
}
