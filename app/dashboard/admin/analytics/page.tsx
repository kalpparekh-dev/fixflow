import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminAnalyticsView } from "@/components/analytics/admin-analytics-view";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import {
  getAdminAnalyticsData,
  resolveAnalyticsDateFilter,
} from "@/lib/analytics/admin-analytics";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Admin Analytics — FixFlow",
  description:
    "Organization-wide complaint trends, SLA resolution performance, department workloads, and CSV exports.",
};

interface AdminAnalyticsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function AdminAnalyticsContent({
  searchParams,
}: AdminAnalyticsPageProps) {
  const session = await requireRoleDashboardSession(
    "admin",
    "/dashboard/admin/analytics"
  );
  const orgId = session.profile.organizationId;
  const resolvedSearch = await searchParams;

  const filter = resolveAnalyticsDateFilter({
    range: typeof resolvedSearch.range === "string" ? resolvedSearch.range : undefined,
    from: typeof resolvedSearch.from === "string" ? resolvedSearch.from : undefined,
    to: typeof resolvedSearch.to === "string" ? resolvedSearch.to : undefined,
    granularity:
      typeof resolvedSearch.granularity === "string"
        ? resolvedSearch.granularity
        : undefined,
  });

  const [analyticsData, notifications] = await Promise.all([
    getAdminAnalyticsData(filter),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="Analytics & Reporting"
      pageSubtitle="Complaint trends, department SLA performance, technician productivity, and CSV exports"
      notifications={notifications}
    >
      <AdminAnalyticsView
        organizationName={session.organization.name}
        filter={filter}
        data={analyticsData}
      />
    </DashboardShell>
  );
}

export default function AdminAnalyticsPage({
  searchParams,
}: AdminAnalyticsPageProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminAnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}
