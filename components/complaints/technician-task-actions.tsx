"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { RepairEvidenceUploader } from "@/components/complaints/repair-evidence-uploader";
import { StatusBadge } from "@/components/dashboard/status-badge";

interface TechnicianTaskActionsProps {
  complaintId: string;
  ticketCode: string;
  complaintStatus: string;
  assignmentId: string;
  assignmentStatus: string;
  assignmentNotes: string | null;
  existingEvidenceCount: number;
  redirectOnDeclineTo?: string;
}

const TRANSITION_LABELS: Record<
  string,
  { label: string; description: string; requiresConfirmation: boolean }
> = {
  in_progress: {
    label: "Start Work (In Progress)",
    description: "Mark this ticket as actively being worked on.",
    requiresConfirmation: false,
  },
  awaiting_confirmation: {
    label: "Submit for Reporter Confirmation",
    description:
      "Notify the reporter that repair work is complete and ready to verify.",
    requiresConfirmation: true,
  },
  resolved: {
    label: "Mark Resolved",
    description:
      "Mark the maintenance issue as resolved and complete the active task.",
    requiresConfirmation: true,
  },
};

function getAllowedTechnicianTransitions(complaintStatus: string): string[] {
  switch (complaintStatus) {
    case "assigned":
    case "reopened":
      return ["in_progress", "awaiting_confirmation", "resolved"];
    case "in_progress":
      return ["awaiting_confirmation", "resolved"];
    case "awaiting_confirmation":
      return ["resolved"];
    default:
      return [];
  }
}

export function TechnicianTaskActions({
  complaintId,
  ticketCode,
  complaintStatus,
  assignmentId,
  assignmentStatus,
  assignmentNotes,
  existingEvidenceCount,
  redirectOnDeclineTo,
}: TechnicianTaskActionsProps) {
  const router = useRouter();

  const [responseNotes, setResponseNotes] = useState("");
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [responding, setResponding] = useState(false);

  const allowedTransitions = getAllowedTechnicianTransitions(complaintStatus);
  const [nextStatus, setNextStatus] = useState(allowedTransitions[0] ?? "");
  const [progressMessage, setProgressMessage] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [confirmingStatus, setConfirmingStatus] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isPendingAcceptance =
    assignmentStatus === "pending" &&
    complaintStatus !== "resolved" &&
    complaintStatus !== "closed";

  const canUploadEvidence =
    !isPendingAcceptance &&
    ["assigned", "reopened", "in_progress", "awaiting_confirmation"].includes(
      complaintStatus
    );

  const selectedTransition = nextStatus ? TRANSITION_LABELS[nextStatus] : null;

  async function handleAssignmentDecision(decision: "accept" | "decline") {
    if (responding) return;
    setError(null);
    setSuccess(null);

    if (responseNotes.trim().length > 1000) {
      setError("Response notes must be at most 1000 characters.");
      return;
    }

    setResponding(true);
    try {
      const trimmed = responseNotes.trim();
      const res = await fetch(`/api/assignments/${assignmentId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(trimmed ? { notes: trimmed } : {}),
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to submit assignment response.");
        setConfirmingDecline(false);
        return;
      }

      if (decision === "decline") {
        setSuccess(`${ticketCode} assignment declined and returned to queue.`);
        setConfirmingDecline(false);
        if (redirectOnDeclineTo) {
          router.push(redirectOnDeclineTo);
          router.refresh();
        } else {
          router.refresh();
        }
        return;
      }

      setSuccess(`${ticketCode} accepted. You can now update work progress.`);
      setResponseNotes("");
      router.refresh();
    } catch {
      setError("Network error while responding to assignment.");
    } finally {
      setResponding(false);
    }
  }

  async function executeStatusUpdate() {
    if (!nextStatus || updatingStatus) return;

    setUpdatingStatus(true);
    setError(null);
    setSuccess(null);

    try {
      const trimmedMsg = progressMessage.trim();
      const res = await fetch(`/api/complaints/${complaintId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(trimmedMsg ? { message: trimmedMsg } : {}),
          isInternal,
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to update complaint status.");
        setConfirmingStatus(false);
        return;
      }

      setSuccess(
        `Status updated to "${nextStatus.replace(/_/g, " ")}" for ${ticketCode}.`
      );
      setProgressMessage("");
      setIsInternal(false);
      setConfirmingStatus(false);

      const remaining = getAllowedTechnicianTransitions(nextStatus);
      setNextStatus(remaining[0] ?? "");
      router.refresh();
    } catch {
      setError("Network error while updating status. Please try again.");
      setConfirmingStatus(false);
    } finally {
      setUpdatingStatus(false);
    }
  }

  function handleStatusSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!nextStatus) {
      setError("Select a valid next status.");
      return;
    }
    if (progressMessage.trim().length > 2000) {
      setError("Progress message must be at most 2000 characters.");
      return;
    }

    if (selectedTransition?.requiresConfirmation && !confirmingStatus) {
      setConfirmingStatus(true);
      return;
    }

    void executeStatusUpdate();
  }

  return (
    <section className="space-y-5 rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-grey pb-3">
        <div>
          <h3 className="text-base font-semibold text-charcoal">
            Technician Task Workflow
          </h3>
          <p className="mt-0.5 text-xs text-charcoal-subtle">
            Respond to your assignment, log maintenance progress, and attach resolution evidence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={assignmentStatus} />
          <StatusBadge status={complaintStatus} />
        </div>
      </div>

      {assignmentNotes && (
        <div className="rounded-2xl border border-light-grey bg-ivory/70 px-4 py-3 text-xs text-charcoal-muted">
          <span className="font-semibold text-charcoal">
            Admin assignment notes:
          </span>{" "}
          {assignmentNotes}
        </div>
      )}

      {error && <AuthAlert variant="error" message={error} />}
      {success && <AuthAlert variant="success" message={success} />}

      {isPendingAcceptance ? (
        <div className="space-y-4 rounded-2xl border border-sage/60 bg-pale-mint/35 p-5">
          <div>
            <h4 className="text-sm font-semibold text-charcoal">
              Assignment Acceptance Required
            </h4>
            <p className="mt-1 text-xs text-charcoal-muted">
              Review the complaint details and either accept this task to begin work or decline it so an admin can reassign it.
            </p>
          </div>

          <div>
            <label
              htmlFor={`assign-resp-${assignmentId}`}
              className="block text-xs font-medium text-charcoal"
            >
              Response Notes (optional)
            </label>
            <textarea
              id={`assign-resp-${assignmentId}`}
              rows={2}
              maxLength={1000}
              value={responseNotes}
              onChange={(e) => setResponseNotes(e.target.value)}
              disabled={responding}
              placeholder="Add schedule ETA or reason if declining..."
              className="mt-1.5 w-full rounded-2xl border border-light-grey bg-white px-3.5 py-2 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:outline-none"
            />
          </div>

          {confirmingDecline ? (
            <div
              role="alertdialog"
              aria-label="Confirm declining assignment"
              className="rounded-2xl border border-[#E6C5C5] bg-[#FBF4F4] p-4 text-xs text-[#7A2727]"
            >
              <p className="font-semibold">Confirm Decline</p>
              <p className="mt-1">
                Declining removes {ticketCode} from your active queue and returns it to the open queue for reassignment.
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleAssignmentDecision("decline")}
                  disabled={responding}
                  className="inline-flex items-center rounded-full bg-[#7A2727] px-4 py-2 text-xs font-medium text-white transition-colors hover:opacity-90 disabled:opacity-60"
                >
                  {responding ? "Declining..." : "Confirm Decline"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDecline(false)}
                  disabled={responding}
                  className="inline-flex items-center rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal hover:bg-ivory"
                >
                  Keep Assignment
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleAssignmentDecision("accept")}
                disabled={responding}
                className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
              >
                {responding ? "Accepting..." : "Accept Assignment"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDecline(true)}
                disabled={responding}
                className="inline-flex items-center rounded-full border border-[#E6C5C5] bg-white px-5 py-2.5 text-xs font-medium text-[#7A2727] transition-colors hover:bg-[#FBF4F4] disabled:opacity-50"
              >
                Decline Assignment
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {allowedTransitions.length > 0 ? (
            <form onSubmit={handleStatusSubmit} className="space-y-4">
              <div>
                <p className="text-xs font-medium text-charcoal">
                  Update Complaint Progress
                </p>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {allowedTransitions.map((statusOption) => {
                    const meta = TRANSITION_LABELS[statusOption];
                    const selected = nextStatus === statusOption;
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => {
                          setNextStatus(statusOption);
                          setConfirmingStatus(false);
                        }}
                        disabled={updatingStatus}
                        className={`rounded-2xl border p-3.5 text-left transition-colors ${
                          selected
                            ? "border-sage bg-pale-mint/60 text-charcoal"
                            : "border-light-grey bg-ivory/50 text-charcoal-muted hover:border-sage/70 hover:bg-white"
                        }`}
                      >
                        <p className="text-xs font-semibold text-charcoal">
                          {meta?.label ?? statusOption.replace(/_/g, " ")}
                        </p>
                        <p className="mt-1 text-[11px] leading-snug text-charcoal-subtle">
                          {meta?.description ?? ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor={`progress-msg-${complaintId}`}
                  className="block text-xs font-medium text-charcoal"
                >
                  Progress / Resolution Note (optional)
                </label>
                <textarea
                  id={`progress-msg-${complaintId}`}
                  rows={3}
                  maxLength={2000}
                  value={progressMessage}
                  onChange={(e) => setProgressMessage(e.target.value)}
                  disabled={updatingStatus}
                  placeholder="Describe work performed, parts replaced, or verification details..."
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-charcoal-muted">
                <input
                  type="checkbox"
                  checked={isInternal}
                  onChange={(e) => setIsInternal(e.target.checked)}
                  disabled={updatingStatus}
                  className="mt-0.5 h-4 w-4 rounded border-light-grey accent-charcoal"
                />
                <span>
                  <strong className="text-charcoal">Internal staff note</strong>{" "}
                  — visible to admins and technicians only; hides this timeline entry and alert from the reporter.
                </span>
              </label>

              {confirmingStatus && selectedTransition ? (
                <div
                  role="alertdialog"
                  aria-label="Confirm status transition"
                  className="rounded-2xl border border-sage bg-pale-mint/50 p-4 text-xs text-charcoal"
                >
                  <p className="font-semibold">
                    Confirm: {selectedTransition.label}
                  </p>
                  <p className="mt-1 text-charcoal-muted">
                    {selectedTransition.description} Your active assignment will be marked completed.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void executeStatusUpdate()}
                      disabled={updatingStatus}
                      className="inline-flex items-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                    >
                      {updatingStatus ? "Updating..." : "Confirm Update"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingStatus(false)}
                      disabled={updatingStatus}
                      className="inline-flex items-center rounded-full border border-light-grey bg-white px-4 py-2 text-xs font-medium text-charcoal hover:bg-ivory"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={updatingStatus || !nextStatus}
                    className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                  >
                    {updatingStatus ? "Saving Progress..." : "Update Status"}
                  </button>
                </div>
              )}
            </form>
          ) : (
            <AuthAlert
              variant="info"
              message={`No further technician status changes are available while this ticket is "${complaintStatus.replace(/_/g, " ")}".`}
            />
          )}

          {canUploadEvidence && (
            <RepairEvidenceUploader
              complaintId={complaintId}
              existingEvidenceCount={existingEvidenceCount}
            />
          )}
        </>
      )}
    </section>
  );
}
