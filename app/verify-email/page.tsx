import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { VerifyEmailCard } from "@/components/auth/verify-email-card";

export const metadata: Metadata = {
  title: "Verify Email — FixFlow",
  description: "Confirm your email address to activate your FixFlow account.",
};

export default function VerifyEmailPage() {
  return (
    <AuthShell
      title="Verify your email"
      subtitle="We sent a confirmation link so you can securely access your FixFlow account."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <VerifyEmailCard />
      </Suspense>
    </AuthShell>
  );
}
