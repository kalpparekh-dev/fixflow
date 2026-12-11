import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { TechnicianTaskActions } from "@/components/complaints/technician-task-actions";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { formatShortDate } from "@/components/dashboard/formatters";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import { isValidUuid } from "@/lib/api/validation";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getComplaintDetailById } from "@/lib/dashboard/complaints";
import {
  getTechnicianTaskPreview,
  getUserNotificationsPreview,
} from "@/lib/dashboard/queries";

export const metadata: Metadata = {
  title: "Task Workspace — FixFlow",
  description: "Assigned technician task execution workflow on FixFlow.",
};

async function TechnicianTaskWorkspaceContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireRoleDashboardSession(
    "technician",
    `/dashboard/technician/tasks/${id}`
  );
  const orgId = session.profile.organizationId;

  const [notifications, task] = await Promise.all([
    getUserNotificationsPreview(session.userId, orgId),
    isValidUuid(id)
      ? getTechnicianTaskPreview(id.trim(), session.userId, orgId)
      : Promise.resolve(null),
  ]);

  const complaintDetail = task
    ? await getComplaintDetailById(session, task.complaintId)
    : null;

  const existingEvidenceCount = complaintDetail
    ? complaintDetail.attachments.filter(
        (att) => att.attachmentType === "repair_evidence"
      ).length
    : 0;

  return (
    <DashboardShell
      session={session}
      pageTitle={task ? `Task ${task.ticketCode}` : "Task Workspace"}
      pageSubtitle="Accept assignments, log progress, and upload resolution evidence"
      notifications={notifications}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {!task ? (
          <div className="mx-auto max-w-2xl rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-4">
            <AuthAlert
              variant="error"
              message="This assignment was not found or is no longer actively assigned to your account."
            />
            <Link
              href="/dashboard/technician"
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Back to Technician Dashboard
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/dashboard/technician"
                className="inline-flex items-center rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
              >
                Back to Task Queue
              </Link>
              <Link
                href={`/dashboard/complaints/${task.complaintId}`}
                className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
              >
                Full Complaint Record
              </Link>
            </div>

            <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg border border-light-grey bg-ivory px-2.5 py-1 font-mono text-xs font-semibold text-charcoal">
                  {task.ticketCode}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={task.priority} />
                  <StatusBadge status={task.assignmentStatus} />
                  <StatusBadge status={task.complaintStatus} />
                  {task.isOverdue && <OverdueBadge />}
                </div>
              </div>

              <div>
                <h2 className="text-xl font-semibold text-charcoal">
                  {task.title}
                </h2>
                <p className="mt-1 text-xs text-charcoal-muted">
                  Location: {task.locationLabel ?? "No location tagged"} ·
                  Assigned: {formatShortDate(task.assignedAt)} · Due:{" "}
                  {formatShortDate(task.dueAt)}
                </p>
              </div>

              {complaintDetail?.description && (
                <div className="rounded-2xl border border-light-grey bg-ivory/60 p-4">
                  <p className="text-[11px] font-semibold tracking-wider text-charcoal-subtle uppercase">
                    Issue Description
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-charcoal">
                    {complaintDetail.description}
                  </p>
                </div>
              )}
            </section>

            <TechnicianTaskActions
              complaintId={task.complaintId}
              ticketCode={task.ticketCode}
              complaintStatus={task.complaintStatus}
              assignmentId={task.assignmentId}
              assignmentStatus={task.assignmentStatus}
              assignmentNotes={task.notes}
              existingEvidenceCount={existingEvidenceCount}
              redirectOnDeclineTo="/dashboard/technician"
            />
          </>
        )}
      </div>
    </DashboardShell>
  );
}

export default function TechnicianTaskPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <TechnicianTaskWorkspaceContent params={params} />
    </Suspense>
  );
}
