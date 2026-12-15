import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { ReportComplaintForm } from "@/components/complaints/report-complaint-form";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import {
  getComplaintFormOptions,
  resolveActiveQrLocationForOrganization,
  type QrReportLocationContext,
} from "@/lib/dashboard/complaints";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Report a Problem — FixFlow",
  description:
    "Submit a maintenance complaint with AI-assisted classification and optional photo attachments.",
};

function normalizeQrQueryParam(raw: string | string[] | undefined): string {
  const first = Array.isArray(raw) ? raw[0] : raw;
  return typeof first === "string" ? first.trim() : "";
}

async function ReportComplaintContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ qr?: string | string[] }>;
}) {
  const resolvedParams = await searchParamsPromise;
  const qrToken = normalizeQrQueryParam(resolvedParams.qr);
  const nextPath = qrToken
    ? `/dashboard/reporter/report?qr=${encodeURIComponent(qrToken)}`
    : "/dashboard/reporter/report";

  const session = await requireRoleDashboardSession("reporter", nextPath);
  const orgId = session.profile.organizationId;

  const [options, notifications, qrResolution] = await Promise.all([
    getComplaintFormOptions(orgId),
    getUserNotificationsPreview(session.userId, orgId),
    qrToken ? resolveActiveQrLocationForOrganization(orgId, qrToken) : null,
  ]);

  let qrContext: QrReportLocationContext | null = null;
  let qrError: string | null = null;

  if (qrResolution) {
    if (qrResolution.ok) {
      qrContext = {
        token: qrToken,
        organizationName: session.organization.name,
        location: qrResolution.location,
      };
    } else {
      qrError = qrResolution.error;
    }
  }

  return (
    <DashboardShell
      session={session}
      pageTitle="Report a Problem"
      pageSubtitle={
        qrContext
          ? `QR-verified reporting for ${qrContext.location.name}`
          : "Submit a new maintenance complaint with AI-assisted triage"
      }
      notifications={notifications}
    >
      {options.error ? (
        <AuthAlert variant="error" message={options.error} />
      ) : qrError ? (
        <div className="mx-auto max-w-xl space-y-5 rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <AuthAlert variant="error" message={qrError} />
          <p className="text-sm leading-relaxed text-charcoal-muted">
            To prevent submitting with an outdated or mismatched location, this QR
            reporting link cannot be used. You can return to your portal or open a
            standard manual report instead.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/reporter/report"
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Report Manually Instead
            </Link>
            <Link
              href="/dashboard/reporter"
              className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
            >
              Back to Portal
            </Link>
          </div>
        </div>
      ) : (
        <ReportComplaintForm
          departments={options.departments}
          locations={options.locations}
          qrContext={qrContext}
        />
      )}
    </DashboardShell>
  );
}

export default function ReporterReportPage({
  searchParams,
}: {
  searchParams: Promise<{ qr?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ReportComplaintContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
