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
          className="inline-flex items-center rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
        >
          Back to Complaints
        </Link>

        <Link
          href={`/dashboard/${role}`}
          className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal-muted transition-colors hover:border-sage hover:text-charcoal"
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
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_12px_32px_-20px_rgba(35,40,36,0.1)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-light-grey pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-light-grey bg-ivory px-2.5 py-1 font-mono text-xs font-semibold text-charcoal">
                {complaint.ticketCode}
              </span>
              <span className="rounded-full bg-cream px-3 py-0.5 text-xs font-medium text-charcoal">
                {formatCategoryLabel(complaint.category)}
              </span>
              <span className="rounded-full border border-light-grey bg-white px-2.5 py-0.5 text-xs text-charcoal-subtle">
                Source: {complaint.source.toUpperCase()}
              </span>
            </div>

            <h2 className="mt-3 break-words text-2xl font-semibold tracking-tight text-charcoal">
              {complaint.title}
            </h2>
            <p className="mt-1 text-xs text-charcoal-subtle">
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

        <div className="mt-6">
          <h3 className="text-xs font-semibold tracking-wider text-charcoal-subtle uppercase">
            Description
          </h3>
          <p className="mt-2 break-words whitespace-pre-wrap text-sm leading-relaxed text-charcoal">
            {complaint.description}
          </p>
        </div>

        {complaint.aiSummary && (
          <div className="mt-6 rounded-2xl border border-sage/50 bg-pale-mint/45 p-4 text-xs">
            <p className="font-semibold text-charcoal">
              AI Triage Metadata
            </p>
            <p className="mt-1 text-charcoal-muted">
              Suggested category:{" "}
              <strong className="text-charcoal">
                {formatCategoryLabel(complaint.aiCategory ?? complaint.category)}
              </strong>{" "}
              · Suggested priority:{" "}
              <strong className="text-charcoal">
                {complaint.aiPriority ?? complaint.priority}
              </strong>
            </p>
            <p className="mt-1 text-charcoal-muted">
              Summary: {complaint.aiSummary}
            </p>
          </div>
        )}
      </section>

      {/* AI Advisory Complaint Summary */}
      <ComplaintAiSummaryCard complaintId={complaint.id} />

      {/* Metadata grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
          <h3 className="border-b border-light-grey pb-3 text-base font-semibold text-charcoal">
            Routing &amp; SLA Details
          </h3>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-charcoal-subtle">Department</dt>
              <dd className="mt-0.5 font-medium text-charcoal">
                {complaint.department
                  ? `${complaint.department.name} (${complaint.department.slaHours}h SLA)`
                  : "Unassigned"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Location</dt>
              <dd className="mt-0.5 font-medium text-charcoal">
                {complaint.locationLabel ?? "No location tagged"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Due Date / SLA</dt>
              <dd className="mt-0.5 font-mono text-xs text-charcoal">
                {formatShortDateTime(complaint.dueAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Resolution Date</dt>
              <dd className="mt-0.5 font-mono text-xs text-charcoal">
                {formatShortDateTime(complaint.resolvedAt)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
          <h3 className="border-b border-light-grey pb-3 text-base font-semibold text-charcoal">
            People &amp; Assignment
          </h3>
          <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-charcoal-subtle">Reporter</dt>
              <dd className="mt-0.5 font-medium text-charcoal">
                {complaint.reporter?.name ?? "Organization Reporter"}
              </dd>
              {complaint.reporter?.email && (
                <dd className="text-xs text-charcoal-muted">
                  {complaint.reporter.email}
                </dd>
              )}
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Assigned Technician</dt>
              {complaint.assignedTechnician ? (
                <>
                  <dd className="mt-0.5 font-medium text-charcoal">
                    {complaint.assignedTechnician.name}
                  </dd>
                  <dd className="mt-1 flex items-center gap-2">
                    <StatusBadge
                      status={complaint.assignedTechnician.assignmentStatus}
                    />
                  </dd>
                </>
              ) : (
                <dd className="mt-0.5 text-charcoal-muted">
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
        <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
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
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-grey pb-3">
          <h3 className="text-base font-semibold text-charcoal">
            Attachments ({complaint.attachments.length})
          </h3>
          <span className="text-xs text-charcoal-subtle">
            Signed private links (expire in 5 min)
          </span>
        </div>

        {complaint.attachments.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
            No images attached to this complaint.
          </p>
        ) : (
          <div className="mt-5 space-y-6">
            {complaintPhotos.length > 0 && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-xs font-semibold tracking-wider text-charcoal-subtle uppercase">
                    Complaint Photos ({complaintPhotos.length})
                  </h4>
                  <span className="rounded-full border border-light-grey bg-ivory px-2.5 py-0.5 text-[11px] font-medium text-charcoal-muted">
                    Reporter Submission
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {complaintPhotos.map((att) => (
                    <div
                      key={att.id}
                      className="overflow-hidden rounded-2xl border border-light-grey bg-ivory/50"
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
                        <div className="flex h-44 items-center justify-center bg-cream text-xs text-charcoal-muted">
                          Preview unavailable
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <span className="font-medium text-charcoal">
                          Complaint Photo
                        </span>
                        <span className="font-mono text-charcoal-subtle">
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
                  <h4 className="text-xs font-semibold tracking-wider text-charcoal-subtle uppercase">
                    Resolution Evidence ({repairEvidence.length})
                  </h4>
                  <span className="rounded-full border border-sage bg-pale-mint/70 px-2.5 py-0.5 text-[11px] font-medium text-charcoal">
                    Repair Verification
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {repairEvidence.map((att) => (
                    <div
                      key={att.id}
                      className="overflow-hidden rounded-2xl border border-sage/60 bg-pale-mint/20"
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
                        <div className="flex h-44 items-center justify-center bg-cream text-xs text-charcoal-muted">
                          Preview unavailable
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                        <span className="font-medium text-charcoal">
                          Resolution Evidence
                        </span>
                        <span className="font-mono text-charcoal-subtle">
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
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
        <div className="flex items-center justify-between border-b border-light-grey pb-3">
          <h3 className="text-base font-semibold text-charcoal">
            Activity Timeline
          </h3>
          <span className="text-xs text-charcoal-subtle">Read-only log</span>
        </div>

        {complaint.timeline.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
            No activity updates recorded yet.
          </p>
        ) : (
          <ol className="mt-5 space-y-4">
            {complaint.timeline.map((item) => (
              <li
                key={item.id}
                className="rounded-2xl border border-light-grey bg-ivory/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-charcoal">
                      {item.actorLabel}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-charcoal-muted border border-light-grey">
                      {formatCategoryLabel(item.updateType)}
                    </span>
                    {item.isInternal && (
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold text-charcoal">
                        Internal Note
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-charcoal-subtle">
                    {formatShortDateTime(item.createdAt)}
                  </span>
                </div>

                <p className="mt-2 text-sm text-charcoal">{item.message}</p>

                {item.newStatus && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-charcoal-subtle">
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
