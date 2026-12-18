"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDateTime } from "@/components/dashboard/formatters";
import { StatusBadge } from "@/components/dashboard/status-badge";
import type {
  ComplaintDetailData,
  EligibleTechnicianOption,
} from "@/lib/dashboard/complaints";

interface AdminAssignmentPanelProps {
  complaintId: string;
  ticketCode: string;
  complaintStatus: string;
  currentAssignment: ComplaintDetailData["assignedTechnician"];
  eligibleTechnicians: EligibleTechnicianOption[];
}

export function AdminAssignmentPanel({
  complaintId,
  ticketCode,
  complaintStatus,
  currentAssignment,
  eligibleTechnicians,
}: AdminAssignmentPanelProps) {
  const router = useRouter();
  const isTerminalStatus =
    complaintStatus === "resolved" || complaintStatus === "closed";

  const availableTechs = eligibleTechnicians.filter(
    (tech) => tech.id !== currentAssignment?.technicianId
  );

  const [selectedTechId, setSelectedTechId] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmingReassign, setConfirmingReassign] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const selectedTech = eligibleTechnicians.find(
    (tech) => tech.id === selectedTechId
  );

  async function executeAssignment() {
    if (!selectedTechId || submitting) return;

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const trimmedNotes = notes.trim();
      const res = await fetch(`/api/complaints/${complaintId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          technicianId: selectedTechId,
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        }),
      });

      const payload = (await res.json()) as { error?: string };

      if (!res.ok) {
        setError(payload.error ?? "Unable to assign technician.");
        setConfirmingReassign(false);
        return;
      }

      setSuccess(
        currentAssignment
          ? `${ticketCode} has been reassigned to ${selectedTech?.name ?? "the selected technician"}.`
          : `${ticketCode} has been assigned to ${selectedTech?.name ?? "the selected technician"}.`
      );
      setSelectedTechId("");
      setNotes("");
      setConfirmingReassign(false);
      router.refresh();
    } catch {
      setError("Network error while assigning technician. Please try again.");
      setConfirmingReassign(false);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedTechId) {
      setError("Please select an active technician first.");
      return;
    }

    if (notes.trim().length > 1000) {
      setError("Assignment notes must be at most 1000 characters.");
      return;
    }

    if (currentAssignment && !confirmingReassign) {
      setConfirmingReassign(true);
      return;
    }

    void executeAssignment();
  }

  return (
    <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.14)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-grey pb-3">
        <div>
          <h3 className="text-base font-bold text-ink">
            Technician Assignment
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            Assign or reassign an active technician within your organization.
          </p>
        </div>
        {currentAssignment && (
          <StatusBadge status={currentAssignment.assignmentStatus} />
        )}
      </div>

      {currentAssignment && (
        <div className="mt-4 rounded-2xl border border-neutral-grey bg-surface-grey p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">
              Current assignee: {currentAssignment.name}
            </span>
            <span className="font-mono text-muted">
              Assigned {formatShortDateTime(currentAssignment.assignedAt)}
            </span>
          </div>
          {currentAssignment.acceptedAt && (
            <p className="mt-1 text-muted">
              Accepted on {formatShortDateTime(currentAssignment.acceptedAt)}
            </p>
          )}
          {currentAssignment.notes && (
            <p className="mt-2 rounded-xl border border-neutral-grey bg-white px-3 py-2 text-ink-soft">
              <strong className="text-ink">Assignment notes:</strong>{" "}
              {currentAssignment.notes}
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="mt-4">
          <AuthAlert variant="error" message={error} />
        </div>
      )}
      {success && (
        <div className="mt-4">
          <AuthAlert variant="success" message={success} />
        </div>
      )}

      {isTerminalStatus ? (
        <div className="mt-4">
          <AuthAlert
            variant="info"
            message="This complaint is currently resolved or closed and cannot be assigned or reassigned."
          />
        </div>
      ) : eligibleTechnicians.length === 0 ? (
        <div className="mt-4">
          <AuthAlert
            variant="info"
            message="No active technicians are available in your organization yet. Invite a technician to assign this ticket."
          />
        </div>
      ) : availableTechs.length === 0 ? (
        <div className="mt-4">
          <AuthAlert
            variant="info"
            message="This complaint is already assigned to the only active technician in your organization."
          />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label
                htmlFor="assign-technician-select"
                className="block text-xs font-semibold text-ink"
              >
                {currentAssignment ? "Reassign to Technician" : "Select Technician"}
              </label>
              <select
                id="assign-technician-select"
                value={selectedTechId}
                onChange={(e) => {
                  setSelectedTechId(e.target.value);
                  setConfirmingReassign(false);
                }}
                disabled={submitting}
                className="mt-1.5 w-full rounded-2xl border border-neutral-grey bg-white px-3.5 py-2.5 text-sm text-ink transition-colors focus:border-cobalt focus:outline-none"
              >
                <option value="">Choose a technician...</option>
                {availableTechs.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.name}
                    {tech.departmentName ? ` · ${tech.departmentName}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="assign-notes-input"
                className="block text-xs font-semibold text-ink"
              >
                Assignment Instructions (optional)
              </label>
              <textarea
                id="assign-notes-input"
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={submitting}
                placeholder="Add access instructions, parts context, or priority notes..."
                className="mt-1.5 w-full rounded-2xl border border-neutral-grey bg-white px-3.5 py-2 text-sm text-ink placeholder:text-muted transition-colors focus:border-cobalt focus:outline-none"
              />
            </div>
          </div>

          {confirmingReassign && currentAssignment && selectedTech && (
            <div
              role="alertdialog"
              aria-label="Confirm technician reassignment"
              className="rounded-2xl border-2 border-ink bg-neon p-4 text-xs text-ink"
            >
              <p className="font-bold">Confirm Reassignment</p>
              <p className="mt-1 leading-relaxed text-ink-soft">
                Reassigning {ticketCode} will deactivate{" "}
                <strong className="text-ink">{currentAssignment.name}</strong>&apos;s current assignment
                and send a new pending assignment to{" "}
                <strong className="text-ink">{selectedTech.name}</strong>.
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void executeAssignment()}
                  disabled={submitting}
                  className="inline-flex items-center rounded-full bg-cobalt px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:opacity-60"
                >
                  {submitting ? "Reassigning..." : "Confirm Reassignment"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReassign(false)}
                  disabled={submitting}
                  className="inline-flex items-center rounded-full border border-ink bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-surface-grey"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!confirmingReassign && (
            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={submitting || !selectedTechId}
                className="inline-flex items-center rounded-full bg-cobalt px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting
                  ? "Saving Assignment..."
                  : currentAssignment
                    ? "Reassign Technician"
                    : "Assign Technician"}
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
