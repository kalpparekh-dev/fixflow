import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireOrganizationSession } from "@/lib/auth/web-auth";

export const metadata: Metadata = {
  title: "Dashboard — FixFlow",
  description: "Role-based FixFlow workspace overview.",
};

async function DashboardRedirectContent() {
  const session = await requireOrganizationSession("/dashboard");
  redirect(`/dashboard/${session.profile.role}`);
  return null;
}

export default function DashboardRedirectPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardRedirectContent />
    </Suspense>
  );
}
