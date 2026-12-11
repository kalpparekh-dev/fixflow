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
    <div className="rounded-2xl border border-sage/60 bg-pale-mint/30 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/complaints/${task.complaintId}`}
              className="rounded-lg border border-light-grey bg-white px-2 py-0.5 font-mono text-xs font-semibold text-charcoal hover:border-sage"
            >
              {task.ticketCode}
            </Link>
            <PriorityBadge priority={task.priority} />
            <StatusBadge status={task.assignmentStatus} />
            {task.isOverdue && <OverdueBadge />}
          </div>
          <Link
            href={`/dashboard/complaints/${task.complaintId}`}
            className="mt-2 block text-sm font-semibold text-charcoal hover:underline"
          >
            {task.title}
          </Link>
          <p className="mt-0.5 text-xs text-charcoal-subtle">
            {task.locationLabel ?? "No location tagged"} · Assigned{" "}
            {formatShortDate(task.assignedAt)} · Due {formatShortDate(task.dueAt)}
          </p>
        </div>

        <Link
          href={`/dashboard/technician/tasks/${task.assignmentId}`}
          className="inline-flex items-center rounded-full border border-light-grey bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal hover:border-sage"
        >
          Open Task
        </Link>
      </div>

      {task.notes && (
        <p className="rounded-xl border border-light-grey bg-white px-3 py-2 text-xs text-charcoal-muted">
          <strong className="text-charcoal">Assignment notes:</strong>{" "}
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
        className="w-full rounded-xl border border-light-grey bg-white px-3 py-2 text-xs text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:outline-none"
      />

      {confirmingDecline ? (
        <div
          role="alertdialog"
          aria-label={`Confirm decline for ${task.ticketCode}`}
          className="rounded-xl border border-[#E6C5C5] bg-[#FBF4F4] p-3 text-xs text-[#7A2727]"
        >
          <p className="font-semibold">
            Decline {task.ticketCode} and return to open queue?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void respond("decline")}
              disabled={submitting}
              className="inline-flex items-center rounded-full bg-[#7A2727] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Declining..." : "Confirm Decline"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDecline(false)}
              disabled={submitting}
              className="inline-flex items-center rounded-full border border-light-grey bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal hover:bg-ivory"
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
            className="inline-flex items-center rounded-full bg-charcoal px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Accept"}
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDecline(true)}
            disabled={submitting}
            className="inline-flex items-center rounded-full border border-[#E6C5C5] bg-white px-4 py-1.5 text-xs font-medium text-[#7A2727] transition-colors hover:bg-[#FBF4F4] disabled:opacity-50"
          >
            Decline
          </button>
        </div>
      )}
    </div>
  );
}
