"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatCategoryLabel } from "@/components/dashboard/formatters";
import { FeatureIcon } from "@/components/icons";

interface InsightsPayload {
  windowDays: number;
  totalRecentComplaints: number;
  frequentCategories: Array<{
    category: string;
    recentCount: number;
    previousCount: number;
    unresolvedCount: number;
    delta: number;
  }>;
  locationHotspots: Array<{
    locationId: string;
    locationLabel: string;
    complaintCount: number;
    unresolvedCount: number;
    topCategory: string;
  }>;
  repeatedPatterns: Array<{
    theme: string;
    category: string;
    occurrences: number;
    unresolvedCount: number;
  }>;
  operationalInsights: string[];
  usedAi: boolean;
  advisoryNote: string;
}

export function RecurringInsightsPanel() {
  const [windowDays, setWindowDays] = useState<30 | 90>(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [insights, setInsights] = useState<InsightsPayload | null>(null);

  const loadInsights = useCallback(async (days: 30 | 90) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/insights?windowDays=${days}`);
      const payload = (await res.json().catch(() => ({}))) as {
        insights?: InsightsPayload;
        error?: string;
      };
      if (!res.ok || !payload.insights) {
        setError(payload.error ?? "Unable to load recurring issue intelligence.");
        return;
      }
      setInsights(payload.insights);
    } catch {
      setError("Network error while loading recurring insights.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadInsights(windowDays));
  }, [loadInsights, windowDays]);

  return (
    <section className="rounded-3xl border border-sage/60 bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-grey pb-4">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sage/50 bg-pale-mint/60 text-charcoal">
            <FeatureIcon name="spark" className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Recurring Issue Intelligence
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Detects frequent categories, location hotspots, and repeated problems in your organization.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {([30, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setWindowDays(days)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                windowDays === days
                  ? "border-charcoal bg-charcoal text-white"
                  : "border-light-grey bg-ivory text-charcoal-muted hover:border-sage hover:text-charcoal"
              }`}
            >
              Last {days}d
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <AuthAlert variant="error" message={error} />
        </div>
      ) : loading || !insights ? (
        <p className="mt-4 text-xs text-charcoal-muted">
          Analyzing organization maintenance trends...
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          <div className="rounded-2xl border border-sage/45 bg-pale-mint/35 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-charcoal">
                Operational Highlights ({insights.windowDays}-day window ·{" "}
                {insights.totalRecentComplaints} tickets)
              </p>
              <span className="rounded-full border border-light-grey bg-white px-2.5 py-0.5 text-[11px] font-medium text-charcoal-muted">
                {insights.usedAi ? "Gemini Narrative + SQL Stats" : "Deterministic SQL Stats"}
              </span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-charcoal-muted">
              {insights.operationalInsights.map((bullet, idx) => (
                <li key={idx}>{bullet}</li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-light-grey bg-ivory/60 p-4">
              <h3 className="font-semibold text-charcoal">Top Categories</h3>
              {insights.frequentCategories.length === 0 ? (
                <p className="mt-2 text-charcoal-subtle">No recent tickets.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {insights.frequentCategories.map((c) => (
                    <li
                      key={c.category}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-charcoal">
                        {formatCategoryLabel(c.category)}
                      </span>
                      <span className="font-mono text-charcoal-muted">
                        {c.recentCount} ({c.delta >= 0 ? `+${c.delta}` : c.delta})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-light-grey bg-ivory/60 p-4">
              <h3 className="font-semibold text-charcoal">Location Hotspots</h3>
              {insights.locationHotspots.length === 0 ? (
                <p className="mt-2 text-charcoal-subtle">
                  No location recorded 2+ tickets in this window.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {insights.locationHotspots.map((loc) => (
                    <li
                      key={loc.locationId}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium text-charcoal">
                        {loc.locationLabel}
                      </span>
                      <span className="shrink-0 font-mono text-charcoal-muted">
                        {loc.complaintCount} ({loc.unresolvedCount} open)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-light-grey bg-ivory/60 p-4">
              <h3 className="font-semibold text-charcoal">Repeated Themes</h3>
              {insights.repeatedPatterns.length === 0 ? (
                <p className="mt-2 text-charcoal-subtle">
                  No repeated keyword clusters detected.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {insights.repeatedPatterns.map((p, idx) => (
                    <li
                      key={`${p.category}-${idx}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate font-medium text-charcoal">
                        {p.theme}
                      </span>
                      <span className="shrink-0 font-mono text-charcoal-muted">
                        {p.occurrences}x
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="text-[11px] text-charcoal-subtle">
            {insights.advisoryNote}
          </p>
        </div>
      )}
    </section>
  );
}
