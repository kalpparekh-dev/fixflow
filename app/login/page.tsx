import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In — FixFlow",
  description: "Sign in to your FixFlow complaint and maintenance workspace.",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in to FixFlow"
      subtitle="Access your organization workspace to report, track, or resolve maintenance issues."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
