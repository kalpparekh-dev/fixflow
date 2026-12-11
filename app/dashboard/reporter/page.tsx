import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { ReporterOverview } from "@/components/dashboard/reporter-overview";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import {
  getReporterDashboardData,
  getUserNotificationsPreview,
} from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Reporter Dashboard — FixFlow",
  description: "View your submitted maintenance complaints and track resolution progress.",
};

async function ReporterDashboardContent() {
  const session = await requireRoleDashboardSession(
    "reporter",
    "/dashboard/reporter"
  );
  const orgId = session.profile.organizationId;

  const [data, notifications] = await Promise.all([
    getReporterDashboardData(session.userId, orgId),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="My Maintenance Portal"
      pageSubtitle="Track status updates for complaints submitted by your account"
      notifications={notifications}
    >
      <ReporterOverview data={data} />
    </DashboardShell>
  );
}

export default function ReporterDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ReporterDashboardContent />
    </Suspense>
  );
}
