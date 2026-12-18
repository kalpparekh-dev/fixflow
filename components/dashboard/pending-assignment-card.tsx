"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDate } from "@/components/dashboard/formatters";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import type { TechnicianTaskRow } from "@/lib/dashboard/queries";

interface PendingAssignmentCardProps {
  task: TechnicianTaskRow;
}

export function PendingAssignmentCard({ task }: PendingAssignmentCardProps) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function respond(decision: "accept" | "decline") {
    if (submitting) return;
    setError(null);

    if (notes.trim().length > 1000) {
      setError("Response notes must be at most 1000 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const trimmed = notes.trim();
      const res = await fetch(`/api/assignments/${task.assignmentId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(trimmed ? { notes: trimmed } : {}),
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to submit response.");
        setConfirmingDecline(false);
        return;
      }

      setConfirmingDecline(false);
      router.refresh();
    } catch {
      setError("Network error while responding to assignment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border-2 border-ink bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/complaints/${task.complaintId}`}
              className="rounded-lg border border-ink bg-neon px-2 py-0.5 font-mono text-xs font-bold text-ink hover:bg-neon-hover"
            >
              {task.ticketCode}
            </Link>
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.assignmentStatus} />
            {task.isOverdue && <OverdueBadge />}
          </div>
          <Link
            href={`/dashboard/complaints/${task.complaintId}`}
            className="mt-2 block text-sm font-semibold text-ink hover:text-cobalt hover:underline"
          >
            {task.title}
          </Link>
          <p className="mt-0.5 text-xs text-muted">
            {task.locationLabel ?? "No location tagged"} · Assigned{" "}
            {formatShortDate(task.assignedAt)} · Due {formatShortDate(task.dueAt)}
          </p>
        </div>

        <Link
          href={`/dashboard/technician/tasks/${task.assignmentId}`}
          className="inline-flex items-center rounded-full border border-cobalt-border bg-cobalt-soft px-3.5 py-1.5 text-xs font-semibold text-cobalt transition-colors hover:bg-cobalt hover:text-white"
        >
          Open Task
        </Link>
      </div>

      {task.notes && (
        <p className="rounded-xl border border-neutral-grey bg-surface-grey px-3 py-2 text-xs text-ink-soft">
          <strong className="text-ink">Assignment notes:</strong>{" "}
          {task.notes}
        </p>
      )}

      {error && <AuthAlert variant="error" message={error} />}

      <input
        type="text"
        maxLength={1000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        disabled={submitting}
        placeholder="Optional response note (ETA or decline reason)..."
        aria-label={`Optional response notes for ${task.ticketCode}`}
        className="w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-cobalt focus:outline-none"
      />

      {confirmingDecline ? (
        <div
          role="alertdialog"
          aria-label={`Confirm decline for ${task.ticketCode}`}
          className="rounded-xl border border-error-border bg-error-soft p-3 text-xs text-error-ink"
        >
          <p className="font-semibold">
            Decline {task.ticketCode} and return to open queue?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void respond("decline")}
              disabled={submitting}
              className="inline-flex items-center rounded-full bg-error-ink px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Declining..." : "Confirm Decline"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDecline(false)}
              disabled={submitting}
              className="inline-flex items-center rounded-full border border-neutral-grey bg-white px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-grey"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void respond("accept")}
            disabled={submitting}
            className="inline-flex items-center rounded-full bg-cobalt px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Accept"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDecline(true)}
            disabled={submitting}
            className="inline-flex items-center rounded-full border border-error-border bg-white px-4 py-1.5 text-xs font-medium text-error-ink transition-colors hover:bg-error-soft disabled:opacity-50"
          >
            Decline
          </button>
        </div>
      )}
    </div>
  );
}
