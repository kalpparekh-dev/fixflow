import Link from "next/link";
import { AuthAlert } from "@/components/auth/auth-alert";
import { AdminAssignmentPanel } from "@/components/complaints/admin-assignment-panel";
import { ComplaintAiSummaryCard } from "@/components/complaints/complaint-ai-summary-card";
import { RepairEvidenceUploader } from "@/components/complaints/repair-evidence-uploader";
import { ReporterFeedbackPanel } from "@/components/complaints/reporter-feedback-panel";
import { TechnicianTaskActions } from "@/components/complaints/technician-task-actions";
import {
  formatCategoryLabel,
  formatShortDateTime,
} from "@/components/dashboard/formatters";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import type { UserRole } from "@/lib/auth/web-auth";
import type { ComplaintDetailData } from "@/lib/dashboard/complaints";

interface ComplaintDetailViewProps {
  role: UserRole;
  complaint: ComplaintDetailData;
  createdTicketCode: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ComplaintDetailView({
  role,
  complaint,
  createdTicketCode,
}: ComplaintDetailViewProps) {
  const complaintPhotos = complaint.attachments.filter(
    (att) => att.attachmentType !== "repair_evidence"
  );
  const repairEvidence = complaint.attachments.filter(
    (att) => att.attachmentType === "repair_evidence"
  );

  const isAssignedTech =
    role === "technician" && Boolean(complaint.assignedTechnician?.isCurrentUser);

  const canAdminUploadEvidence =
    role === "admin" &&
    ["assigned", "reopened", "in_progress", "awaiting_confirmation", "resolved"].includes(
      complaint.status
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/complaints"
          className="inline-flex items-center rounded-full border border-cobalt-border bg-white px-4 py-2 text-xs font-semibold text-cobalt transition-colors hover:bg-cobalt-soft"
        >
          Back to Complaints
        </Link>

        <Link
          href={`/dashboard/${role}`}
          className="inline-flex items-center rounded-full border border-ink bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-neon"
        >
          Dashboard Overview
        </Link>
      </div>

      {createdTicketCode && (
        <AuthAlert
          variant="success"
          message={`Complaint ${createdTicketCode} has been created and logged for your organization.`}
        />
      )}

      {/* Header + Description */}
      <section className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_12px_32px_-20px_rgba(17,17,17,0.14)]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink bg-neon p-6 sm:px-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-ink bg-white px-2.5 py-1 font-mono text-xs font-bold text-ink">
                {complaint.ticketCode}
              </span>
              <span className="rounded-full border border-ink bg-white px-3 py-0.5 text-xs font-semibold text-ink">
                {formatCategoryLabel(complaint.category)}
              </span>
              <span className="rounded-full border border-cobalt bg-cobalt px-2.5 py-0.5 text-xs font-semibold text-white">
                Source: {complaint.source.toUpperCase()}
              </span>
            </div>

            <h2 className="mt-3 break-words text-2xl font-bold tracking-tight text-ink">
              {complaint.title}
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              Submitted {formatShortDateTime(complaint.createdAt)} · Last updated{" "}
              {formatShortDateTime(complaint.updatedAt)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={complaint.priority} />
            <StatusBadge status={complaint.status} />
            {complaint.isOverdue && <OverdueBadge />}
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <div>
            <h3 className="text-xs font-bold tracking-wider text-cobalt uppercase">
              Description
            </h3>
            <p className="mt-2 break-words whitespace-pre-wrap text-sm leading-relaxed text-ink">
              {complaint.description}
            </p>
          </div>

          {complaint.aiSummary && (
            <div className="mt-6 rounded-2xl border border-cobalt-border bg-cobalt-soft p-4 text-xs">
              <p className="font-bold text-cobalt">
                AI Triage Metadata
              </p>
              <p className="mt-1 text-ink-soft">
                Suggested category:{" "}
                <strong className="text-ink">
                  {formatCategoryLabel(complaint.aiCategory ?? complaint.category)}
                </strong>{" "}
                · Suggested priority:{" "}
                <strong className="text-ink">
                  {complaint.aiPriority ?? complaint.priority}
                </strong>
              </p>
              <p className="mt-1 text-ink-soft">
                Summary: {complaint.aiSummary}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* AI Advisory Complaint Summary */}
      <ComplaintAiSummaryCard complaintId={complaint.id} />

      {/* Metadata grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_8px_24px_-18px_rgba(17,17,17,0.14)]">
          <h3 className="border-b-2 border-ink bg-cobalt-soft px-6 py-3.5 text-base font-bold text-ink">
            Routing &amp; SLA Details
          </h3>
          <dl className="grid grid-cols-1 gap-4 p-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Department</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {complaint.department
                  ? `${complaint.department.name} (${complaint.department.slaHours}h SLA)`
                  : "Unassigned"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Location</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {complaint.locationLabel ?? "No location tagged"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Due Date / SLA</dt>
              <dd className="mt-0.5 font-mono text-xs text-ink">
                {formatShortDateTime(complaint.dueAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Resolution Date</dt>
              <dd className="mt-0.5 font-mono text-xs text-ink">
                {formatShortDateTime(complaint.resolvedAt)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_8px_24px_-18px_rgba(17,17,17,0.14)]">
          <h3 className="border-b-2 border-ink bg-surface-grey px-6 py-3.5 text-base font-bold text-ink">
            People &amp; Assignment
          </h3>
          <dl className="grid grid-cols-1 gap-4 p-6 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Reporter</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {complaint.reporter?.name ?? "Organization Reporter"}
              </dd>
              {complaint.reporter?.email && (
                <dd className="text-xs text-muted">
                  {complaint.reporter.email}
                </dd>
              )}
            </div>
            <div>
              <dt className="text-xs text-muted">Assigned Technician</dt>
              {complaint.assignedTechnician ? (
                <>
                  <dd className="mt-0.5 font-semibold text-ink">
                    {complaint.assignedTechnician.name}
                  </dd>
                  <dd className="mt-1 flex items-center gap-2">
                    <StatusBadge
                      status={complaint.assignedTechnician.assignmentStatus}
                    />
                  </dd>
                </>
              ) : (
                <dd className="mt-0.5 text-muted">
                  Not assigned yet
                </dd>
              )}
            </div>
          </dl>
        </div>
      </section>

      {/* Role-specific Workflow Panels */}
      {role === "admin" && (
        <AdminAssignmentPanel
          complaintId={complaint.id}
          ticketCode={complaint.ticketCode}
          complaintStatus={complaint.status}
          currentAssignment={complaint.assignedTechnician}
          eligibleTechnicians={complaint.eligibleTechnicians}
        />
      )}

      {isAssignedTech && complaint.assignedTechnician && (
        <TechnicianTaskActions
          complaintId={complaint.id}
          ticketCode={complaint.ticketCode}
          complaintStatus={complaint.status}
          assignmentId={complaint.assignedTechnician.assignmentId}
          assignmentStatus={complaint.assignedTechnician.assignmentStatus}
          assignmentNotes={complaint.assignedTechnician.notes}
          existingEvidenceCount={repairEvidence.length}
          redirectOnDeclineTo="/dashboard/technician"
        />
      )}

      {canAdminUploadEvidence && (
        <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.12)]">
          <RepairEvidenceUploader
            complaintId={complaint.id}
            existingEvidenceCount={repairEvidence.length}
          />
        </section>
      )}

      <ReporterFeedbackPanel
        complaintId={complaint.id}
        ticketCode={complaint.ticketCode}
        complaintStatus={complaint.status}
        resolvedAt={complaint.resolvedAt}
        evidenceCount={repairEvidence.length}
        feedback={complaint.feedback}
        canSubmit={role === "reporter" && complaint.isReporterOwner}
      />

      {/* Attachments */}
      <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-grey pb-3">
          <h3 className="text-base font-bold text-ink">
            Attachments ({complaint.attachments.length})
          </h3>
          <span className="text-xs text-muted">
            Signed private links (expire in 5 min)
          </span>
        </div>

        {complaint.attachments.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-4 py-6 text-center text-xs text-muted">
            No images attached to this complaint.
          </p>
        ) : (
          <div className="mt-5 space-y-6">
            {complaintPhotos.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-bold tracking-wider text-muted uppercase">
                    Complaint Photos ({complaintPhotos.length})
                  </h4>
                  <span className="rounded-full border border-neutral-grey bg-surface-grey px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                    Reporter Submission
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {complaintPhotos.map((att) => (
                    <div
                      key={att.id}
                      className="overflow-hidden rounded-2xl border border-neutral-grey bg-surface-grey"
                    >
                      {att.signedDownloadUrl ? (
                        <a
                          href={att.signedDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={att.signedDownloadUrl}
                            alt="Reporter complaint photo"
                            className="h-44 w-full object-cover"
                          />
                        </a>
                      ) : (
                        <div className="flex h-44 items-center justify-center bg-surface-grey text-xs text-ink">
                          Preview unavailable
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-ink">
                          Complaint Photo
                        </span>
                        <span className="font-mono text-muted">
                          {formatBytes(att.sizeBytes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {repairEvidence.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-bold tracking-wider text-cobalt uppercase">
                    Resolution Evidence ({repairEvidence.length})
                  </h4>
                  <span className="rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-0.5 text-[11px] font-bold text-cobalt">
                    Repair Verification
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {repairEvidence.map((att) => (
                    <div
                      key={att.id}
                      className="overflow-hidden rounded-2xl border border-cobalt-border bg-cobalt-soft/55"
                    >
                      {att.signedDownloadUrl ? (
                        <a
                          href={att.signedDownloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={att.signedDownloadUrl}
                            alt="Technician repair evidence"
                            className="h-44 w-full object-cover"
                          />
                        </a>
                      ) : (
                        <div className="flex h-44 items-center justify-center bg-surface-grey text-xs text-ink">
                          Preview unavailable
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <span className="font-semibold text-ink">
                          Resolution Evidence
                        </span>
                        <span className="font-mono text-muted">
                          {formatBytes(att.sizeBytes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Read-only Activity Timeline */}
      <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.12)]">
        <div className="flex items-center justify-between border-b border-neutral-grey pb-3">
          <h3 className="text-base font-bold text-ink">
            Activity Timeline
          </h3>
          <span className="text-xs text-muted">Read-only log</span>
        </div>

        {complaint.timeline.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-4 py-6 text-center text-xs text-muted">
            No activity updates recorded yet.
          </p>
        ) : (
          <ol className="mt-5 space-y-4">
            {complaint.timeline.map((item) => (
              <li
                key={item.id}
                className="rounded-2xl border border-neutral-grey bg-surface-grey p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-ink">
                      {item.actorLabel}
                    </span>
                    <span className="rounded-full border border-neutral-grey bg-white px-2 py-0.5 text-[11px] font-medium text-muted">
                      {formatCategoryLabel(item.updateType)}
                    </span>
                    {item.isInternal && (
                      <span className="rounded-full border border-ink bg-neon px-2 py-0.5 text-[11px] font-bold text-ink">
                        Internal Note
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-muted">
                    {formatShortDateTime(item.createdAt)}
                  </span>
                </div>

                <p className="mt-2 text-sm text-ink">{item.message}</p>

                {item.newStatus && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                    {item.oldStatus && (
                      <>
                        <StatusBadge status={item.oldStatus} />
                        <span>→</span>
                      </>
                    )}
                    <StatusBadge status={item.newStatus} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
