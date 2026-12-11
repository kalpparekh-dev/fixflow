import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create Account — FixFlow",
  description: "Create a FixFlow account and verify your email to join or set up an organization.",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="Create your FixFlow account"
      subtitle="Verify your email address first, then create an organization or join with an invitation."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <SignupForm />
      </Suspense>
    </AuthShell>
  );
}
