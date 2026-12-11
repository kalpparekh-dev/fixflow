"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { RecurringInsightsPanel } from "@/components/analytics/recurring-insights-panel";
import {
  ComparisonBarChart,
  ComplaintTrendLineChart,
  DistributionDonutChart,
  type ComparisonSeriesBar,
  type DonutSlice,
} from "@/components/analytics/charts";
import { formatCategoryLabel } from "@/components/dashboard/formatters";
import { StatCard } from "@/components/dashboard/stat-card";
import type {
  AdminAnalyticsData,
  AnalyticsDatePreset,
  AnalyticsGranularity,
  ResolvedAnalyticsFilter,
} from "@/lib/analytics/admin-analytics";

interface AdminAnalyticsViewProps {
  organizationName: string;
  filter: ResolvedAnalyticsFilter;
  data: AdminAnalyticsData;
}

const PRESET_OPTIONS: Array<{ key: AnalyticsDatePreset; label: string }> = [
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "year", label: "This year" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Custom range" },
];

const GRANULARITY_OPTIONS: Array<{ key: AnalyticsGranularity; label: string }> = [
  { key: "day", label: "Daily" },
  { key: "week", label: "Weekly" },
  { key: "month", label: "Monthly" },
];

const CATEGORY_COLORS = [
  "#587255",
  "#A8BFA3",
  "#B97A4B",
  "#4A6670",
  "#8C7A5B",
  "#7C867E",
  "#A44B4B",
  "#C7D4C3",
];

const PRIORITY_STYLES: Record<string, { label: string; barClass: string }> = {
  urgent: { label: "Urgent", barClass: "bg-[#A44B4B]" },
  high: { label: "High", barClass: "bg-[#B97A4B]" },
  medium: { label: "Medium", barClass: "bg-sage" },
  low: { label: "Low", barClass: "bg-charcoal/55" },
};

function buildAnalyticsUrl(params: {
  range: AnalyticsDatePreset;
  granularity: AnalyticsGranularity;
  from?: string | null;
  to?: string | null;
}): string {
  const qs = new URLSearchParams();
  qs.set("range", params.range);
  qs.set("granularity", params.granularity);
  if (params.range === "custom" && params.from && params.to) {
    qs.set("from", params.from);
    qs.set("to", params.to);
  }
  return `/dashboard/admin/analytics?${qs.toString()}`;
}

export function AdminAnalyticsView({
  organizationName,
  filter,
  data,
}: AdminAnalyticsViewProps) {
  const router = useRouter();
  const [customFrom, setCustomFrom] = useState(
    filter.fromDate ?? new Date().toISOString().slice(0, 10)
  );
  const [customTo, setCustomTo] = useState(
    filter.toDate ?? new Date().toISOString().slice(0, 10)
  );
  const [customModeOpen, setCustomModeOpen] = useState(filter.preset === "custom");
  const [customError, setCustomError] = useState<string | null>(null);

  const [exportDepartmentId, setExportDepartmentId] = useState("");
  const [exportStatus, setExportStatus] = useState("");

  function navigateWithParams(next: {
    range: AnalyticsDatePreset;
    granularity?: AnalyticsGranularity;
    from?: string | null;
    to?: string | null;
  }) {
    setCustomError(null);
    router.push(
      buildAnalyticsUrl({
        range: next.range,
        granularity: next.granularity ?? filter.granularity,
        from: next.from,
        to: next.to,
      })
    );
  }

  function handlePresetSelect(preset: AnalyticsDatePreset) {
    if (preset === "custom") {
      setCustomModeOpen(true);
      return;
    }
    setCustomModeOpen(false);
    const nextGranularity =
      preset === "year" || preset === "all" ? "month" : filter.granularity;
    navigateWithParams({ range: preset, granularity: nextGranularity });
  }

  function handleCustomSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customFrom || !customTo) {
      setCustomError("Select both start and end dates.");
      return;
    }
    if (customFrom > customTo) {
      setCustomError("Start date cannot be after end date.");
      return;
    }
    navigateWithParams({
      range: "custom",
      granularity: filter.granularity,
      from: customFrom,
      to: customTo,
    });
  }

  const exportUrl = (() => {
    const qs = new URLSearchParams();
    qs.set("range", filter.preset);
    if (filter.preset === "custom" && filter.fromDate && filter.toDate) {
      qs.set("from", filter.fromDate);
      qs.set("to", filter.toDate);
    }
    if (exportDepartmentId) {
      qs.set("departmentId", exportDepartmentId);
    }
    if (exportStatus) {
      qs.set("status", exportStatus);
    }
    return `/api/analytics/export?${qs.toString()}`;
  })();

  if (data.error) {
    return <AuthAlert variant="error" message={data.error} />;
  }

  const { overview, categories, priorities, departments, technicians, resolution } =
    data;

  const statusSlices: DonutSlice[] = [
    { key: "open", label: "Open", count: overview.open, color: "#D6C5A9" },
    {
      key: "assigned",
      label: "Assigned",
      count: overview.assigned,
      color: "#A8BFA3",
    },
    {
      key: "in_progress",
      label: "In Progress",
      count: overview.inProgress,
      color: "#587255",
    },
    {
      key: "awaiting_confirmation",
      label: "Awaiting Confirmation",
      count: overview.awaitingConfirmation,
      color: "#B97A4B",
    },
    {
      key: "resolved",
      label: "Resolved",
      count: overview.resolved,
      color: "#769870",
    },
    { key: "closed", label: "Closed", count: overview.closed, color: "#7C867E" },
    {
      key: "reopened",
      label: "Reopened",
      count: overview.reopened,
      color: "#A44B4B",
    },
  ];

  const categorySlices: DonutSlice[] = categories.map((cat, idx) => ({
    key: cat.category,
    label: formatCategoryLabel(cat.category),
    count: cat.total,
    color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
  }));

  const highUnresolvedCategories = [...categories]
    .filter((c) => c.unresolved > 0)
    .sort((a, b) => b.unresolved - a.unresolved || b.overdue - a.overdue);

  const departmentBars: ComparisonSeriesBar[] = departments.map((dept) => ({
    id: dept.departmentId,
    label: dept.name,
    sublabel: dept.slaHours ? `${dept.slaHours}h SLA` : undefined,
    total: dept.total,
    badgeText:
      dept.overdue > 0 ? `${dept.overdue} overdue` : undefined,
    segments: [
      { key: "open", label: "Open / Active", value: dept.open, color: "#B97A4B" },
      {
        key: "resolved",
        label: "Resolved / Closed",
        value: dept.resolved,
        color: "#587255",
      },
    ],
  }));

  const technicianBars: ComparisonSeriesBar[] = technicians.map((tech) => ({
    id: tech.technicianId,
    label: tech.name,
    sublabel: tech.departmentName ?? "Unassigned department",
    total: tech.totalAssignments,
    badgeText:
      tech.overdueActiveAssignments > 0
        ? `${tech.overdueActiveAssignments} overdue`
        : undefined,
    segments: [
      {
        key: "pending",
        label: "Pending",
        value: tech.pendingAssignments,
        color: "#D6C5A9",
      },
      {
        key: "accepted",
        label: "Accepted / Active",
        value: tech.acceptedAssignments,
        color: "#A8BFA3",
      },
      {
        key: "completed",
        label: "Completed",
        value: tech.completedAssignments,
        color: "#587255",
      },
    ],
  }));

  const maxPriorityTotal = Math.max(...priorities.map((p) => p.total), 1);

  return (
    <div className="space-y-8">
      <RecurringInsightsPanel />

      {/* Filter + CSV Export Bar */}
      <section className="rounded-3xl border border-light-grey bg-white p-5 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-charcoal">
                Reporting Window &amp; Date Filters
              </h2>
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Active scope for {organizationName}:{" "}
                <strong className="text-charcoal">{filter.label}</strong>
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {PRESET_OPTIONS.map((option) => {
                const isActive =
                  option.key === "custom"
                    ? customModeOpen || filter.preset === "custom"
                    : !customModeOpen && filter.preset === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => handlePresetSelect(option.key)}
                    aria-pressed={isActive}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-charcoal bg-charcoal text-white"
                        : "border-light-grey bg-ivory text-charcoal hover:border-sage hover:bg-pale-mint/50"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {customModeOpen && (
              <form
                onSubmit={handleCustomSubmit}
                className="flex flex-wrap items-end gap-3 rounded-2xl border border-light-grey bg-ivory/70 p-3.5"
              >
                <div>
                  <label
                    htmlFor="analytics-from-date"
                    className="block text-[11px] font-medium text-charcoal-muted"
                  >
                    From (UTC)
                  </label>
                  <input
                    id="analytics-from-date"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="mt-1 rounded-xl border border-light-grey bg-white px-3 py-1.5 text-xs text-charcoal focus:border-sage focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="analytics-to-date"
                    className="block text-[11px] font-medium text-charcoal-muted"
                  >
                    To (UTC)
                  </label>
                  <input
                    id="analytics-to-date"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="mt-1 rounded-xl border border-light-grey bg-white px-3 py-1.5 text-xs text-charcoal focus:border-sage focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
                >
                  Apply Range
                </button>
              </form>
            )}
          </div>

          {/* CSV Export Box */}
          <div className="rounded-2xl border border-light-grey bg-ivory/70 p-4 lg:w-96">
            <p className="text-xs font-semibold text-charcoal">
              Export Complaint Report (CSV)
            </p>
            <p className="mt-0.5 text-[11px] text-charcoal-muted">
              Exports organization-authorized complaint records matching the active date range without internal notes or private reporter contact fields.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={exportDepartmentId}
                onChange={(e) => setExportDepartmentId(e.target.value)}
                aria-label="Filter CSV export by department"
                className="rounded-xl border border-light-grey bg-white px-2.5 py-1.5 text-xs text-charcoal focus:border-sage focus:outline-none"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.departmentId} value={d.departmentId}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={exportStatus}
                onChange={(e) => setExportStatus(e.target.value)}
                aria-label="Filter CSV export by status"
                className="rounded-xl border border-light-grey bg-white px-2.5 py-1.5 text-xs text-charcoal focus:border-sage focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="awaiting_confirmation">Awaiting Confirmation</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
                <option value="reopened">Reopened</option>
              </select>
            </div>

            <a
              href={exportUrl}
              download
              className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Download CSV Report
            </a>
          </div>
        </div>

        {(filter.validationError || customError) && (
          <div className="mt-4">
            <AuthAlert
              variant="error"
              message={customError ?? filter.validationError ?? ""}
            />
          </div>
        )}
      </section>

      {/* A. Complaint Overview */}
      <section aria-label="Complaint overview metrics">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-charcoal">
            Complaint Overview
          </h2>
          <p className="text-xs text-charcoal-subtle">
            Live database counts within selected UTC range
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard
            label="Total Complaints"
            value={overview.total}
            helper={`Assigned queue: ${overview.assigned}`}
          />
          <StatCard
            label="Open"
            value={overview.open}
            helper="Awaiting assignment"
            accent="cream"
          />
          <StatCard
            label="In Progress"
            value={overview.inProgress}
            helper="Active repair work"
          />
          <StatCard
            label="Awaiting Confirmation"
            value={overview.awaitingConfirmation}
            helper="Pending reporter check"
            accent="cream"
          />
          <StatCard
            label="Resolved"
            value={overview.resolved}
            helper="Marked fixed by staff"
            accent="mint"
          />
          <StatCard
            label="Closed"
            value={overview.closed}
            helper="Completed & closed"
            accent="mint"
          />
          <StatCard
            label="Reopened"
            value={overview.reopened}
            helper="Returned for follow-up"
            accent={overview.reopened > 0 ? "alert" : "default"}
          />
          <StatCard
            label="Overdue"
            value={overview.overdue}
            helper="Past SLA & unresolved"
            accent={overview.overdue > 0 ? "alert" : "default"}
          />
        </div>
      </section>

      {/* B. Complaint Trends */}
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-grey pb-4">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Complaint Creation Trends
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Volume of complaints created over time grouped in UTC
            </p>
          </div>

          <div
            role="group"
            aria-label="Trend granularity"
            className="inline-flex rounded-full border border-light-grey bg-ivory p-1"
          >
            {GRANULARITY_OPTIONS.map((g) => {
              const active = filter.granularity === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() =>
                    navigateWithParams({
                      range: filter.preset,
                      granularity: g.key,
                      from: filter.fromDate,
                      to: filter.toDate,
                    })
                  }
                  aria-pressed={active}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white text-charcoal shadow-xs"
                      : "text-charcoal-muted hover:text-charcoal"
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5">
          <ComplaintTrendLineChart
            points={data.trends}
            granularity={filter.granularity}
            emptyMessage="Submit complaints or widen the selected date range to view daily, weekly, or monthly trends."
          />
        </div>
      </section>

      {/* C. Status & Category Donut Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DistributionDonutChart
          title="Status Distribution"
          subtitle="All 7 complaint workflow statuses in the selected range"
          denominatorNote={`Denominator: ${overview.total} complaint(s) created in selected range`}
          slices={statusSlices}
          emptyMessage="No complaints exist in this date range to plot status distribution."
        />
        <DistributionDonutChart
          title="Category Distribution"
          subtitle="Share of incoming complaints across maintenance categories"
          denominatorNote={`Denominator: ${overview.total} complaint(s) created in selected range`}
          slices={categorySlices}
          emptyMessage="No complaints exist in this date range to plot category distribution."
        />
      </section>

      {/* C2. Category & Priority Analysis */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Most Frequently Reported Categories */}
        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-3">
            <h2 className="text-base font-semibold text-charcoal">
              Most Reported Categories
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Ordered by total tickets in selected range
            </p>
          </div>
          {categories.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
              No category reports in this range.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {categories.map((cat) => (
                <li
                  key={cat.category}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-light-grey bg-ivory/50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-charcoal">
                      {formatCategoryLabel(cat.category)}
                    </p>
                    <p className="text-[11px] text-charcoal-subtle">
                      {cat.resolved} resolved · {cat.unresolved} unresolved
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-2.5 py-1 font-mono font-semibold text-charcoal border border-light-grey">
                    {cat.total}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* High Unresolved Categories */}
        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-3">
            <h2 className="text-base font-semibold text-charcoal">
              High Unresolved Categories
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Categories with pending, active, or reopened backlog
            </p>
          </div>
          {highUnresolvedCategories.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
              No unresolved backlog across categories in this range.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {highUnresolvedCategories.map((cat) => (
                <li
                  key={cat.category}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-light-grey bg-ivory/50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold text-charcoal">
                      {formatCategoryLabel(cat.category)}
                    </p>
                    <p className="text-[11px] text-charcoal-subtle">
                      {cat.overdue > 0
                        ? `${cat.overdue} overdue past SLA`
                        : "Within SLA window"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 font-mono font-semibold border ${
                      cat.overdue > 0
                        ? "border-[#E6C5C5] bg-[#FBF4F4] text-[#7A2727]"
                        : "border-light-grey bg-cream text-charcoal"
                    }`}
                  >
                    {cat.unresolved} open
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Complaints by Priority */}
        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-3">
            <h2 className="text-base font-semibold text-charcoal">
              Complaints by Priority
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Total vs. unresolved counts by urgency level
            </p>
          </div>
          {overview.total === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
              No priority breakdown available in this range.
            </p>
          ) : (
            <ul className="mt-4 space-y-3.5">
              {priorities.map((pr) => {
                const style = PRIORITY_STYLES[pr.priority] ?? {
                  label: pr.priority,
                  barClass: "bg-charcoal",
                };
                const widthPct = Math.round((pr.total / maxPriorityTotal) * 100);
                return (
                  <li key={pr.priority}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-charcoal">
                        {style.label}
                      </span>
                      <span className="font-mono text-charcoal-muted">
                        {pr.total} total · {pr.unresolved} unresolved
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-light-grey">
                      <div
                        className={`h-full rounded-full ${style.barClass}`}
                        style={{
                          width: `${pr.total > 0 ? Math.max(widthPct, 4) : 0}%`,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* D. Department Performance */}
      <section className="space-y-6">
        <ComparisonBarChart
          title="Department Workload Comparison"
          subtitle="Open/active backlog vs. resolved/closed complaints per department"
          bars={departmentBars}
          legend={[
            { key: "open", label: "Open / Active", color: "#B97A4B" },
            { key: "resolved", label: "Resolved / Closed", color: "#587255" },
          ]}
          emptyMessage="No complaints recorded across organization departments in this range."
        />

        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-3">
            <h3 className="text-base font-semibold text-charcoal">
              Department Performance Breakdown
            </h3>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Average resolution time is reported only for resolved tickets with valid timestamps.
            </p>
          </div>

          {departments.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
              No departments configured for this organization yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                    <th className="py-2.5 pr-3 font-medium">Department</th>
                    <th className="py-2.5 px-2 font-medium">SLA</th>
                    <th className="py-2.5 px-2 text-right font-medium">Total</th>
                    <th className="py-2.5 px-2 text-right font-medium">Open</th>
                    <th className="py-2.5 px-2 text-right font-medium">Resolved</th>
                    <th className="py-2.5 px-2 text-right font-medium">Overdue</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Avg Resolution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-grey">
                  {departments.map((dept) => (
                    <tr key={dept.departmentId}>
                      <td className="py-3 pr-3 font-medium text-charcoal">
                        {dept.name}
                        {dept.code && (
                          <span className="ml-2 rounded-md bg-ivory px-1.5 py-0.5 font-mono text-[10px] text-charcoal-subtle">
                            {dept.code}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-mono text-xs text-charcoal-muted">
                        {dept.slaHours ? `${dept.slaHours}h` : "—"}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs font-semibold text-charcoal">
                        {dept.total}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal">
                        {dept.open}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal-muted">
                        {dept.resolved}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs">
                        <span
                          className={
                            dept.overdue > 0
                              ? "font-semibold text-[#7A2727]"
                              : "text-charcoal-muted"
                          }
                        >
                          {dept.overdue}
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs text-charcoal-muted">
                        {dept.avgResolutionHours !== null &&
                        dept.resolvedSampleCount >= 3
                          ? `${dept.avgResolutionHours}h (n=${dept.resolvedSampleCount})`
                          : dept.resolvedSampleCount > 0
                            ? `Insufficient (${dept.resolvedSampleCount}/3)`
                            : "No resolved data"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* E. Technician Performance */}
      <section className="space-y-6">
        <ComparisonBarChart
          title="Technician Assignment Comparison"
          subtitle="Assignment states created within the selected UTC range"
          bars={technicianBars}
          legend={[
            { key: "pending", label: "Pending", color: "#D6C5A9" },
            { key: "accepted", label: "Accepted / Active", color: "#A8BFA3" },
            { key: "completed", label: "Completed", color: "#587255" },
          ]}
          emptyMessage="No technician assignments fall inside the selected date range."
        />

        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-3">
            <h3 className="text-base font-semibold text-charcoal">
              Technician Productivity &amp; SLA Adherence
            </h3>
            <p className="mt-0.5 text-xs text-charcoal-muted">
              Sorted alphabetically to avoid misleading rankings; average completion time requires at least 3 completed assignments with timestamps.
            </p>
          </div>

          {technicians.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
              No active technicians in this organization yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                    <th className="py-2.5 pr-3 font-medium">Technician</th>
                    <th className="py-2.5 px-2 text-right font-medium">Total</th>
                    <th className="py-2.5 px-2 text-right font-medium">Pending</th>
                    <th className="py-2.5 px-2 text-right font-medium">Accepted</th>
                    <th className="py-2.5 px-2 text-right font-medium">Completed</th>
                    <th className="py-2.5 px-2 text-right font-medium">Overdue Active</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Avg Completion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-grey">
                  {technicians.map((tech) => (
                    <tr key={tech.technicianId}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-charcoal">{tech.name}</p>
                        <p className="text-xs text-charcoal-subtle">
                          {tech.departmentName ?? "Unassigned department"}
                        </p>
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs font-semibold text-charcoal">
                        {tech.totalAssignments}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal-muted">
                        {tech.pendingAssignments}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal">
                        {tech.acceptedAssignments}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal-muted">
                        {tech.completedAssignments}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs">
                        <span
                          className={
                            tech.overdueActiveAssignments > 0
                              ? "font-semibold text-[#7A2727]"
                              : "text-charcoal-muted"
                          }
                        >
                          {tech.overdueActiveAssignments}
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs text-charcoal-muted">
                        {tech.avgCompletionHours !== null &&
                        tech.completedSampleCount >= 3
                          ? `${tech.avgCompletionHours}h (n=${tech.completedSampleCount})`
                          : tech.completedSampleCount > 0
                            ? `Insufficient (${tech.completedSampleCount}/3)`
                            : "No completed data"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* F. Resolution & Reporter Satisfaction Performance */}
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
        <div className="border-b border-light-grey pb-4">
          <h2 className="text-base font-semibold text-charcoal">
            Resolution &amp; Reporter Verification Performance
          </h2>
          <p className="mt-1 text-xs text-charcoal-muted">
            Explicit formula denominators are shown beneath each metric so small sample sizes remain transparent.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Avg Resolution Time"
            value={
              resolution.avgResolutionHours !== null
                ? `${resolution.avgResolutionHours}h`
                : "—"
            }
            helper={`Mean (resolved_at - created_at) across ${resolution.resolvedDurationSampleCount} resolved ticket(s)`}
          />
          <StatCard
            label="Resolution Rate"
            value={
              resolution.resolutionRatePct !== null
                ? `${resolution.resolutionRatePct}%`
                : "—"
            }
            helper={`${resolution.resolvedOrClosedCount} resolved/closed ÷ ${resolution.totalComplaints} total complaints`}
            accent="mint"
          />
          <StatCard
            label="Reopened Count"
            value={resolution.currentlyReopenedCount}
            helper={`${resolution.everReopenedCount} complaint(s) reopened at least once`}
            accent={resolution.currentlyReopenedCount > 0 ? "alert" : "default"}
          />
          <StatCard
            label="Reporter Satisfaction"
            value={
              resolution.avgRating !== null
                ? `${resolution.avgRating} / 5`
                : "—"
            }
            helper={`Average star rating across ${resolution.feedbackCount} submitted feedback record(s)`}
            accent="cream"
          />
          <StatCard
            label="Confirmed Resolved"
            value={
              resolution.verificationRatePct !== null
                ? `${resolution.verificationRatePct}%`
                : "—"
            }
            helper={`${resolution.confirmedResolvedCount} confirmed ÷ ${resolution.feedbackCount} verification response(s)`}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 rounded-2xl border border-light-grey bg-ivory/70 p-4 text-xs sm:grid-cols-3">
          <div>
            <p className="font-semibold text-charcoal">
              Verification Eligibility &amp; Responses
            </p>
            <p className="mt-1 text-charcoal-muted">
              <strong className="font-mono text-charcoal">
                {resolution.eligibleForVerificationCount}
              </strong>{" "}
              complaint(s) reached awaiting confirmation, resolved, or closed;{" "}
              <strong className="font-mono text-charcoal">
                {resolution.feedbackCount}
              </strong>{" "}
              received reporter feedback.
            </p>
          </div>
          <div>
            <p className="font-semibold text-charcoal">
              Confirmed vs. Disputed Fixes
            </p>
            <p className="mt-1 text-charcoal-muted">
              <strong className="font-mono text-charcoal">
                {resolution.confirmedResolvedCount}
              </strong>{" "}
              confirmed fixed ·{" "}
              <strong className="font-mono text-[#7A2727]">
                {resolution.reportedUnresolvedCount}
              </strong>{" "}
              reported unresolved.
            </p>
          </div>
          <div>
            <p className="font-semibold text-charcoal">
              Final Closure Status
            </p>
            <p className="mt-1 text-charcoal-muted">
              <strong className="font-mono text-charcoal">
                {resolution.closedCount}
              </strong>{" "}
              closed ·{" "}
              <strong className="font-mono text-charcoal">
                {resolution.awaitingConfirmationCount}
              </strong>{" "}
              awaiting confirmation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
