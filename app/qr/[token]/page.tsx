import type { Metadata } from "next";
import { Suspense } from "react";
import { QrScanResolver } from "@/components/complaints/qr-scan-resolver";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireOrganizationSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "QR Location Check — FixFlow",
  description:
    "Verify a facility QR code location in your authenticated FixFlow organization.",
};

function decodeQrTokenParam(rawToken: string): string {
  try {
    return decodeURIComponent(rawToken).trim();
  } catch {
    return rawToken.trim();
  }
}

async function QrScanContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ token: string }>;
}) {
  const { token: rawToken } = await paramsPromise;
  const cleanToken = decodeQrTokenParam(rawToken ?? "");
  const nextPath = cleanToken
    ? `/qr/${encodeURIComponent(cleanToken)}`
    : "/dashboard";

  const session = await requireOrganizationSession(nextPath);
  const notifications = await getUserNotificationsPreview(
    session.userId,
    session.profile.organizationId
  );

  return (
    <DashboardShell
      session={session}
      pageTitle="QR Location Lookup"
      pageSubtitle="Verified facility location check for your organization"
      notifications={notifications}
    >
      <QrScanResolver
        token={cleanToken}
        organizationName={session.organization.name}
        role={session.profile.role}
      />
    </DashboardShell>
  );
}

export default function QrScanPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <QrScanContent paramsPromise={params} />
    </Suspense>
  );
}
