import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { ReportComplaintForm } from "@/components/complaints/report-complaint-form";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getComplaintFormOptions } from "@/lib/dashboard/complaints";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Report a Problem — FixFlow",
  description: "Submit a maintenance complaint with AI-assisted classification and optional photo attachments.",
};

async function ReportComplaintContent() {
  const session = await requireRoleDashboardSession(
    "reporter",
    "/dashboard/reporter/report"
  );
  const orgId = session.profile.organizationId;

  const [options, notifications] = await Promise.all([
    getComplaintFormOptions(orgId),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  return (
    <DashboardShell
      session={session}
      pageTitle="Report a Problem"
      pageSubtitle="Submit a new maintenance complaint with AI-assisted triage"
      notifications={notifications}
    >
      {options.error ? (
        <AuthAlert variant="error" message={options.error} />
      ) : (
        <ReportComplaintForm
          departments={options.departments}
          locations={options.locations}
        />
      )}
    </DashboardShell>
  );
}

export default function ReporterReportPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ReportComplaintContent />
    </Suspense>
  );
}
