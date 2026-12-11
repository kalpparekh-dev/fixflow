"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDateTime } from "@/components/dashboard/formatters";
import type { ComplaintFeedbackItem } from "@/lib/dashboard/complaints";

interface ReporterFeedbackPanelProps {
  complaintId: string;
  ticketCode: string;
  complaintStatus: string;
  resolvedAt: string | null;
  evidenceCount: number;
  feedback: ComplaintFeedbackItem | null;
  canSubmit: boolean;
}

export function ReporterFeedbackPanel({
  complaintId,
  ticketCode,
  complaintStatus,
  resolvedAt,
  evidenceCount,
  feedback,
  canSubmit,
}: ReporterFeedbackPanelProps) {
  const router = useRouter();

  const [rating, setRating] = useState<number>(5);
  const [resolvedConfirmed, setResolvedConfirmed] = useState<boolean>(true);
  const [comment, setComment] = useState("");
  const [confirmingReopen, setConfirmingReopen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isFeedbackStage = ["awaiting_confirmation", "resolved", "closed"].includes(
    complaintStatus
  );
  const isConfirmationStage =
    complaintStatus === "awaiting_confirmation" || complaintStatus === "resolved";

  if (!feedback && (!canSubmit || !isFeedbackStage)) {
    return null;
  }

  async function submitNewFeedback() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const trimmedComment = comment.trim();
      const res = await fetch(`/api/complaints/${complaintId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          resolvedConfirmed,
          ...(trimmedComment ? { comment: trimmedComment } : {}),
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to submit resolution feedback.");
        setConfirmingReopen(false);
        return;
      }

      setSuccess(
        resolvedConfirmed
          ? `Thank you! Resolution confirmed and ${ticketCode} feedback recorded.`
          : `Feedback recorded and ${ticketCode} has been reopened for follow-up.`
      );
      setComment("");
      setConfirmingReopen(false);
      router.refresh();
    } catch {
      setError("Network error while submitting feedback. Please try again.");
      setConfirmingReopen(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitFollowUpConfirmation(nextStatus: "closed" | "reopened") {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const trimmedComment = comment.trim();
      const res = await fetch(`/api/complaints/${complaintId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(trimmedComment ? { message: trimmedComment } : {}),
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(payload.error ?? "Unable to update confirmation status.");
        return;
      }

      setSuccess(
        nextStatus === "closed"
          ? `${ticketCode} confirmed resolved and closed.`
          : `${ticketCode} reopened for further work.`
      );
      setComment("");
      setConfirmingReopen(false);
      router.refresh();
    } catch {
      setError("Network error while updating confirmation.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (comment.trim().length > 1000) {
      setError("Feedback comment must be at most 1000 characters.");
      return;
    }

    if (!resolvedConfirmed && !confirmingReopen) {
      setConfirmingReopen(true);
      return;
    }

    void submitNewFeedback();
  }

  return (
    <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-grey pb-3">
        <div>
          <h3 className="text-base font-semibold text-charcoal">
            Resolution Verification &amp; Feedback
          </h3>
          <p className="mt-0.5 text-xs text-charcoal-subtle">
            {resolvedAt
              ? `Marked resolved ${formatShortDateTime(resolvedAt)}`
              : "Review resolution evidence and confirm whether the issue is fixed."}
            {evidenceCount > 0
              ? ` · ${evidenceCount} resolution photo${evidenceCount === 1 ? "" : "s"} attached below`
              : ""}
          </p>
        </div>

        {feedback && (
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
              feedback.resolvedConfirmed
                ? "border-sage bg-pale-mint text-charcoal"
                : "border-[#E3C9B6] bg-[#FAF1EA] text-[#6E4427]"
            }`}
          >
            {feedback.resolvedConfirmed
              ? "Resolution Confirmed"
              : "Reported Unresolved"}
          </span>
        )}
      </div>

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

      {feedback ? (
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-light-grey bg-ivory/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-charcoal">
                  Reporter Rating:
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-0.5 font-mono text-xs font-semibold text-charcoal border border-light-grey">
                  {feedback.rating} / 5
                </span>
              </div>
              <span className="font-mono text-[11px] text-charcoal-subtle">
                Submitted {formatShortDateTime(feedback.createdAt)}
              </span>
            </div>

            {feedback.comment && (
              <p className="mt-2.5 text-sm leading-relaxed text-charcoal">
                &ldquo;{feedback.comment}&rdquo;
              </p>
            )}
          </div>

          {canSubmit && isConfirmationStage && (
            <div className="rounded-2xl border border-sage/60 bg-pale-mint/35 p-4 space-y-3">
              <p className="text-xs font-semibold text-charcoal">
                Follow-up Resolution Verification
              </p>
              <p className="text-xs text-charcoal-muted">
                Your initial feedback is already recorded. Please confirm whether the latest work resolved the issue so this ticket can be closed or reopened.
              </p>
              <textarea
                rows={2}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                disabled={submitting}
                placeholder="Optional follow-up note..."
                className="w-full rounded-2xl border border-light-grey bg-white px-3.5 py-2 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:outline-none"
              />
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void submitFollowUpConfirmation("closed")}
                  disabled={submitting}
                  className="inline-flex items-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                >
                  {submitting ? "Updating..." : "Confirm Resolved & Close"}
                </button>
                <button
                  type="button"
                  onClick={() => void submitFollowUpConfirmation("reopened")}
                  disabled={submitting}
                  className="inline-flex items-center rounded-full border border-[#E3C9B6] bg-white px-4 py-2 text-xs font-medium text-[#6E4427] transition-colors hover:bg-[#FAF1EA] disabled:opacity-50"
                >
                  {submitting ? "Updating..." : "Still Unresolved — Reopen"}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleFormSubmit} className="mt-4 space-y-5">
          <div>
            <p className="text-xs font-medium text-charcoal">
              Was this maintenance issue resolved satisfactorily?
            </p>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setResolvedConfirmed(true);
                  setConfirmingReopen(false);
                }}
                disabled={submitting}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  resolvedConfirmed
                    ? "border-sage bg-pale-mint/60 text-charcoal"
                    : "border-light-grey bg-ivory/60 text-charcoal-muted hover:bg-white"
                }`}
              >
                <p className="text-xs font-semibold text-charcoal">
                  Yes, Issue Resolved
                </p>
                <p className="mt-1 text-[11px] text-charcoal-subtle">
                  {isConfirmationStage
                    ? "Confirms the fix and closes the ticket."
                    : "Records your confirmation on the closed ticket."}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setResolvedConfirmed(false);
                  setConfirmingReopen(false);
                }}
                disabled={submitting}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  !resolvedConfirmed
                    ? "border-[#E3C9B6] bg-[#FAF1EA] text-[#6E4427]"
                    : "border-light-grey bg-ivory/60 text-charcoal-muted hover:bg-white"
                }`}
              >
                <p className="text-xs font-semibold text-charcoal">
                  No, Still Unresolved
                </p>
                <p className="mt-1 text-[11px] text-charcoal-subtle">
                  {isConfirmationStage
                    ? "Reopens the complaint so the team can follow up."
                    : "Records that the issue needs further attention."}
                </p>
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-charcoal">
              Service Rating (1 = Poor, 5 = Excellent)
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRating(value)}
                  disabled={submitting}
                  aria-pressed={rating === value}
                  className={`inline-flex h-10 min-w-14 items-center justify-center rounded-xl border px-3 font-mono text-xs font-semibold transition-colors ${
                    rating === value
                      ? "border-charcoal bg-charcoal text-white"
                      : "border-light-grey bg-ivory/70 text-charcoal hover:border-sage hover:bg-white"
                  }`}
                >
                  {value} ★
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor={`feedback-comment-${complaintId}`}
              className="block text-xs font-medium text-charcoal"
            >
              Feedback Comment (optional)
            </label>
            <textarea
              id={`feedback-comment-${complaintId}`}
              rows={3}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              disabled={submitting}
              placeholder={
                resolvedConfirmed
                  ? "Share any comments on speed, quality, or communication..."
                  : "Describe what still needs to be fixed..."
              }
              className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
            />
          </div>

          {confirmingReopen && !resolvedConfirmed ? (
            <div
              role="alertdialog"
              aria-label="Confirm reopening complaint"
              className="rounded-2xl border border-[#E3C9B6] bg-[#FAF1EA] p-4 text-xs text-[#6E4427]"
            >
              <p className="font-semibold">Confirm Reopen Request</p>
              <p className="mt-1">
                Submitting with &ldquo;No, Still Unresolved&rdquo; will submit your feedback and reopen {ticketCode} for follow-up.
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void submitNewFeedback()}
                  disabled={submitting}
                  className="inline-flex items-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit & Reopen Ticket"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReopen(false)}
                  disabled={submitting}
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
                disabled={submitting}
                className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
              >
                {submitting
                  ? "Submitting Feedback..."
                  : resolvedConfirmed
                    ? "Submit Verification & Feedback"
                    : "Submit Feedback & Reopen"}
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
