import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import {
  NotificationsCenterView,
  type NotificationFeedRow,
} from "@/components/notifications/notifications-center-view";
import { requireOrganizationSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Notifications — FixFlow",
  description:
    "View real-time in-app complaint updates, assignments, and SLA alerts.",
};

async function NotificationsPageContent() {
  const session = await requireOrganizationSession("/dashboard/notifications");
  const orgId = session.profile.organizationId;
  const supabase = await createClient();

  const [preview, feedRes] = await Promise.all([
    getUserNotificationsPreview(session.userId, orgId),
    supabase
      .from("notifications")
      .select(
        "id, complaint_id, type, title, body, is_read, read_at, created_at",
        { count: "exact" }
      )
      .eq("organization_id", orgId)
      .eq("recipient_id", session.userId)
      .order("created_at", { ascending: false })
      .range(0, 29),
  ]);

  const initialItems: NotificationFeedRow[] = (feedRes.data ?? []).map((n) => ({
    id: n.id,
    complaintId: n.complaint_id,
    type: n.type,
    title: n.title,
    body: n.body,
    isRead: n.is_read,
    readAt: n.read_at,
    createdAt: n.created_at,
  }));

  return (
    <DashboardShell
      session={session}
      pageTitle="Notifications"
      pageSubtitle="Real-time updates for your complaints, assignments, and SLA alerts"
      notifications={preview}
    >
      <NotificationsCenterView
        userId={session.userId}
        organizationId={orgId}
        initialItems={initialItems}
        initialUnreadCount={preview.unreadCount}
        initialTotalCount={feedRes.count ?? initialItems.length}
      />
    </DashboardShell>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <NotificationsPageContent />
    </Suspense>
  );
}
