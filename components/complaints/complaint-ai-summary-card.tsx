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
    <section className="rounded-3xl border-2 border-ink bg-cobalt-soft p-6 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.14)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-ink bg-neon text-ink">
            <FeatureIcon name="spark" className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-ink">
              AI Advisory Complaint Summary
            </h3>
            <p className="text-xs text-ink-soft">
              Generates a structured overview from authorized complaint fields without replacing the original ticket.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerateSummary()}
          disabled={loading}
          className="rounded-full bg-cobalt px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:opacity-55"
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
        <div className="mt-4 space-y-3 rounded-2xl border border-ink bg-white p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink">
              Main Problem: {summary.mainProblem}
            </span>
            <span className="rounded-full border border-ink bg-neon px-2.5 py-0.5 text-[11px] font-bold text-ink">
              {summary.usedAi ? "Gemini Summary" : "Structured Fallback"}
            </span>
          </div>

          <p className="text-ink-soft">{summary.shortSummary}</p>

          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            <div>
              <p className="font-bold tracking-wider text-cobalt uppercase">
                Reported Details
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-ink-soft">
                {summary.reportedDetails.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-bold tracking-wider text-cobalt uppercase">
                Suggested Next Steps
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-ink-soft">
                {summary.suggestedNextSteps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          <p className="border-t border-neutral-grey pt-2 text-[11px] text-muted">
            {summary.advisoryNote}
          </p>
        </div>
      )}
    </section>
  );
}
