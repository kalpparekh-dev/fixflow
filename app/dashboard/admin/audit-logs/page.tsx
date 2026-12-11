import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditLogsView } from "@/components/admin/audit-logs-view";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import {
  getOrganizationAuditLogs,
  resolveAuditLogFilters,
} from "@/lib/audit/audit-logs";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Audit Logs — FixFlow",
  description:
    "Organization-scoped security and administrative audit trail for FixFlow.",
};

interface AdminAuditLogsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function AdminAuditLogsContent({
  searchParams,
}: AdminAuditLogsPageProps) {
  const session = await requireRoleDashboardSession(
    "admin",
    "/dashboard/admin/audit-logs"
  );
  const orgId = session.profile.organizationId;
  const resolvedSearch = await searchParams;

  const filter = resolveAuditLogFilters({
    q: typeof resolvedSearch.q === "string" ? resolvedSearch.q : undefined,
    category:
      typeof resolvedSearch.category === "string"
        ? resolvedSearch.category
        : undefined,
    from:
      typeof resolvedSearch.from === "string" ? resolvedSearch.from : undefined,
    to: typeof resolvedSearch.to === "string" ? resolvedSearch.to : undefined,
    page:
      typeof resolvedSearch.page === "string" ? resolvedSearch.page : undefined,
  });

  const [initialResult, notifications] = await Promise.all([
    getOrganizationAuditLogs(orgId, filter),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="Audit Logs"
      pageSubtitle="Append-only record of administrative, member, invitation, and configuration events"
      notifications={notifications}
    >
      <AuditLogsView
        organizationName={session.organization.name}
        filter={filter}
        initialResult={initialResult}
      />
    </DashboardShell>
  );
}

export default function AdminAuditLogsPage({
  searchParams,
}: AdminAuditLogsPageProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminAuditLogsContent searchParams={searchParams} />
    </Suspense>
  );
}
