import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { TechnicianOverview } from "@/components/dashboard/technician-overview";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import {
  getTechnicianDashboardData,
  getUserNotificationsPreview,
} from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Technician Dashboard — FixFlow",
  description: "View assigned maintenance complaints, priorities, and SLA due dates.",
};

async function TechnicianDashboardContent() {
  const session = await requireRoleDashboardSession(
    "technician",
    "/dashboard/technician"
  );
  const orgId = session.profile.organizationId;

  const [data, notifications] = await Promise.all([
    getTechnicianDashboardData(session.userId, orgId),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="Technician Task Queue"
      pageSubtitle="Review assigned complaints, priorities, locations, and SLA deadlines"
      notifications={notifications}
    >
      <TechnicianOverview data={data} />
    </DashboardShell>
  );
}

export default function TechnicianDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <TechnicianDashboardContent />
    </Suspense>
  );
}
