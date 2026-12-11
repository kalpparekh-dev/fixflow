import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminOverview } from "@/components/dashboard/admin-overview";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import {
  getAdminDashboardData,
  getUserNotificationsPreview,
} from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Admin Dashboard — FixFlow",
  description: "Organization-wide complaint analytics, department SLAs, and technician workload overview.",
};

async function AdminDashboardContent() {
  const session = await requireRoleDashboardSession("admin", "/dashboard/admin");
  const orgId = session.profile.organizationId;

  const [data, notifications] = await Promise.all([
    getAdminDashboardData(orgId),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="Admin Overview"
      pageSubtitle="Organization-wide complaint activity, department SLAs, and technician capacity"
      notifications={notifications}
    >
      <AdminOverview data={data} organizationName={session.organization.name} />
    </DashboardShell>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
