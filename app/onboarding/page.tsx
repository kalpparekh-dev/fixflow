import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { AuthCardSkeleton } from "@/components/auth/auth-card-skeleton";
import { AuthShell } from "@/components/auth/auth-shell";
import { OnboardingWorkspace } from "@/components/onboarding/onboarding-workspace";
import { requireServerAuthSession } from "@/lib/auth/web-auth";
import { buildInvitationPath, extractInviteToken } from "@/lib/invites/link";

export const metadata: Metadata = {
  title: "Organization Onboarding — FixFlow",
  description: "Create a new organization or join an existing organization on FixFlow.",
};

async function OnboardingContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ invite?: string }>;
}) {
  const params = await searchParamsPromise;
  const inviteToken = extractInviteToken(params.invite ?? "");
  const nextPath = inviteToken ? buildInvitationPath(inviteToken) : "/onboarding";
  const session = await requireServerAuthSession(nextPath);

  if (!session.profile.isActive) {
    return (
      <div className="space-y-5">
        <AuthAlert
          variant="error"
          message="Your FixFlow account has been deactivated by an organization administrator. Please contact your administrator to reactivate your account, or sign out to switch accounts."
        />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-light-grey bg-ivory px-4 py-3 text-xs text-charcoal-muted">
          <span>Signed in as {session.email}</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal transition hover:border-sage hover:bg-cream"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    );
  }

  return <OnboardingWorkspace session={session} />;
}

export default function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  return (
    <AuthShell
      title="Organization setup"
      subtitle="Connect your account to a facility workspace by creating a new organization or accepting an invitation."
      maxWidth="2xl"
    >
      <Suspense fallback={<AuthCardSkeleton />}>
        <OnboardingContent searchParamsPromise={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
