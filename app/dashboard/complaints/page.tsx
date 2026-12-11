import type { Metadata } from "next";
import { Suspense } from "react";
import { ComplaintsListView } from "@/components/complaints/complaints-list-view";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireOrganizationSession } from "@/lib/auth/web-auth";
import {
  getRoleScopedComplaintsList,
  type ComplaintListFilters,
} from "@/lib/dashboard/complaints";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Complaints — FixFlow",
  description: "Search, filter, and inspect complaints scoped to your organization and role.",
};

interface ComplaintsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickParam(
  value: string | string[] | undefined
): string {
  return typeof value === "string" ? value : "";
}

async function ComplaintsListContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireOrganizationSession("/dashboard/complaints");
  const resolved = await searchParams;

  const rawPage = Number(pickParam(resolved.page) || "1");
  const filters: ComplaintListFilters = {
    q: pickParam(resolved.q),
    status: pickParam(resolved.status),
    priority: pickParam(resolved.priority),
    category: pickParam(resolved.category),
    departmentId: pickParam(resolved.department),
    locationId: pickParam(resolved.location),
    dateFrom: pickParam(resolved.from),
    dateTo: pickParam(resolved.to),
    page: Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1,
  };

  const [result, notifications] = await Promise.all([
    getRoleScopedComplaintsList(session, filters),
    getUserNotificationsPreview(session.userId, session.profile.organizationId),
  ]);

  const pageTitle =
    session.profile.role === "admin"
      ? "Organization Complaints"
      : session.profile.role === "technician"
        ? "Assigned Complaints"
        : "My Complaints";

  return (
    <DashboardShell
      session={session}
      pageTitle={pageTitle}
      pageSubtitle={`Role-scoped complaint directory for ${session.organization.name}`}
      notifications={notifications}
    >
      <ComplaintsListView
        role={session.profile.role}
        filters={filters}
        result={result}
      />
    </DashboardShell>
  );
}

export default function ComplaintsPage({ searchParams }: ComplaintsPageProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ComplaintsListContent searchParams={searchParams} />
    </Suspense>
  );
}
