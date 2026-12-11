import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password — FixFlow",
  description: "Request a password reset link for your FixFlow account.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we will send you a secure link to choose a new password."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <ForgotPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
