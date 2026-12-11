import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { getServerAuthSession } from "@/lib/auth/web-auth";

export const metadata: Metadata = {
  title: "Set New Password — FixFlow",
  description: "Choose a new password for your FixFlow account.",
};

async function ResetPasswordContent() {
  const session = await getServerAuthSession();
  return (
    <ResetPasswordForm
      hasSession={Boolean(session)}
      email={session?.email ?? null}
    />
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password for your FixFlow account."
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </AuthShell>
  );
}
