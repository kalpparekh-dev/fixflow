"use client";

import { useState } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { FeatureIcon } from "@/components/icons";

interface ComplaintSummaryPayload {
  shortSummary: string;
  mainProblem: string;
  reportedDetails: string[];
  suggestedNextSteps: string[];
  advisoryNote: string;
  usedAi: boolean;
}

export function ComplaintAiSummaryCard({
  complaintId,
}: {
  complaintId: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ComplaintSummaryPayload | null>(null);

  async function handleGenerateSummary() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/complaints/${complaintId}/summary`, {
        method: "POST",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        summary?: ComplaintSummaryPayload;
        error?: string;
      };
      if (!res.ok || !payload.summary) {
        setError(payload.error ?? "Unable to generate advisory summary.");
        return;
      }
      setSummary(payload.summary);
    } catch {
      setError("Network error while requesting advisory summary.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-3xl border border-sage/60 bg-white p-6 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sage/50 bg-pale-mint/60 text-charcoal">
            <FeatureIcon name="spark" className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-charcoal">
              AI Advisory Complaint Summary
            </h3>
            <p className="text-xs text-charcoal-muted">
              Generates a structured overview from authorized complaint fields without replacing the original ticket.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerateSummary()}
          disabled={loading}
          className="rounded-full border border-sage bg-pale-mint/60 px-4 py-2 text-xs font-semibold text-charcoal transition-colors hover:bg-pale-mint disabled:opacity-55"
        >
          {loading
            ? "Summarizing..."
            : summary
              ? "Refresh Summary"
              : "Generate Summary"}
        </button>
      </div>

      {error && (
        <div className="mt-4">
          <AuthAlert variant="error" message={error} />
        </div>
      )}

      {summary && (
        <div className="mt-4 space-y-3 rounded-2xl border border-light-grey bg-ivory/70 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-charcoal">
              Main Problem: {summary.mainProblem}
            </span>
            <span className="rounded-full border border-light-grey bg-white px-2.5 py-0.5 text-[11px] font-medium text-charcoal-muted">
              {summary.usedAi ? "Gemini Summary" : "Structured Fallback"}
            </span>
          </div>

          <p className="text-charcoal-muted">{summary.shortSummary}</p>

          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            <div>
              <p className="font-semibold tracking-wider text-charcoal-subtle uppercase">
                Reported Details
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-charcoal-muted">
                {summary.reportedDetails.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-semibold tracking-wider text-charcoal-subtle uppercase">
                Suggested Next Steps
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-charcoal-muted">
                {summary.suggestedNextSteps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="border-t border-light-grey pt-2 text-[11px] text-charcoal-subtle">
            {summary.advisoryNote}
          </p>
        </div>
      )}
    </section>
  );
}
