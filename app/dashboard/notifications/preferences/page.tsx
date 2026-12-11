import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { NotificationPreferencesForm } from "@/components/notifications/notification-preferences-form";
import { requireOrganizationSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";
import { getOrgOutboxHealthSummary } from "@/lib/email/outbox-worker";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Notification Preferences — FixFlow",
  description:
    "Manage your optional FixFlow transactional email notification preferences.",
};

async function NotificationPreferencesContent() {
  // Opt into strict request-time rendering so Next.js 16 cacheComponents never
  // evaluates auth/session timestamps or Supabase client calls during prerendering.
  await connection();

  const session = await requireOrganizationSession(
    "/dashboard/notifications/preferences"
  );
  const orgId = session.profile.organizationId;
  const isAdmin = session.profile.role === "admin";
  const supabase = await createClient();

  const [notifications, prefsRes, outboxHealth] = await Promise.all([
    getUserNotificationsPreview(session.userId, orgId),
    supabase
      .from("notification_preferences")
      .select(
        "assignment_emails, status_emails, resolution_emails, alert_emails, updated_at"
      )
      .eq("user_id", session.userId)
      .eq("organization_id", orgId)
      .maybeSingle(),
    isAdmin
      ? getOrgOutboxHealthSummary(orgId).catch(() => null)
      : Promise.resolve(null),
  ]);

  const initialPreferences = prefsRes.data
    ? {
        assignmentEmails: prefsRes.data.assignment_emails,
        statusEmails: prefsRes.data.status_emails,
        resolutionEmails: prefsRes.data.resolution_emails,
        alertEmails: prefsRes.data.alert_emails,
        updatedAt: prefsRes.data.updated_at,
      }
    : {
        assignmentEmails: true,
        statusEmails: true,
        resolutionEmails: true,
        alertEmails: true,
        updatedAt: null,
      };

  const initialLoadError = prefsRes.error
    ? "Unable to load your saved email preferences right now. Showing default settings."
    : null;

  return (
    <DashboardShell
      session={session}
      pageTitle="Notification Preferences"
      pageSubtitle="Control optional operational emails while keeping account security alerts enabled"
      notifications={notifications}
    >
      <NotificationPreferencesForm
        initialPreferences={initialPreferences}
        initialLoadError={initialLoadError}
        isAdmin={isAdmin}
        outboxHealth={outboxHealth}
      />
    </DashboardShell>
  );
}

export default function NotificationPreferencesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <NotificationPreferencesContent />
    </Suspense>
  );
}
