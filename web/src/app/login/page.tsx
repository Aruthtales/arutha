import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="h-[540px]" aria-hidden />}>
        <AuthForm awal="login" />
      </Suspense>
    </AuthShell>
  );
}
