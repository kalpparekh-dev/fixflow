import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { ComplaintDetailView } from "@/components/complaints/complaint-detail-view";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireOrganizationSession } from "@/lib/auth/web-auth";
import { getComplaintDetailById } from "@/lib/dashboard/complaints";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Complaint Details — FixFlow",
  description: "View complaint details, attachments, and activity history.",
};

interface ComplaintDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

async function ComplaintDetailContent({
  params,
  searchParams,
}: ComplaintDetailPageProps) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const session = await requireOrganizationSession(`/dashboard/complaints/${id}`);
  const orgId = session.profile.organizationId;

  const [complaint, notifications] = await Promise.all([
    getComplaintDetailById(session, id),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  const createdTicketCode =
    typeof resolvedSearch.created === "string" ? resolvedSearch.created : null;

  return (
    <DashboardShell
      session={session}
      pageTitle={complaint ? `Complaint ${complaint.ticketCode}` : "Complaint Unavailable"}
      pageSubtitle="Detailed maintenance record, attachments, and audit history"
      notifications={notifications}
    >
      {!complaint ? (
        <div className="mx-auto max-w-xl rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <AuthAlert
            variant="error"
            message="This complaint was not found or you do not have permission to view it."
          />
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/dashboard/complaints"
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Back to Complaints
            </Link>
            <Link
              href={`/dashboard/${session.profile.role}`}
              className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
            >
              Dashboard Overview
            </Link>
          </div>
        </div>
      ) : (
        <ComplaintDetailView
          role={session.profile.role}
          complaint={complaint}
          createdTicketCode={createdTicketCode}
        />
      )}
    </DashboardShell>
  );
}

export default function ComplaintDetailPage({
  params,
  searchParams,
}: ComplaintDetailPageProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ComplaintDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
