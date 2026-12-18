import Link from "next/link";
import { AuthAlert } from "@/components/auth/auth-alert";
import {
  formatCategoryLabel,
  formatShortDate,
} from "@/components/dashboard/formatters";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import { ArrowRightIcon } from "@/components/icons";
import type { ReporterDashboardData } from "@/lib/dashboard/queries";

interface ReporterOverviewProps {
  data: ReporterDashboardData;
}

export function ReporterOverview({ data }: ReporterOverviewProps) {
  if (data.error) {
    return <AuthAlert variant="error" message={data.error} />;
  }

  const { summary } = data;

  return (
    <div className="space-y-8">
      {/* Primary CTA Banner */}
      <section className="flex flex-col items-start justify-between gap-5 rounded-3xl border-2 border-ink bg-neon p-6 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.16)] sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex rounded-full border border-ink bg-white px-3 py-0.5 text-xs font-bold text-ink">
            Reporter Workspace
          </span>
          <h2 className="mt-2.5 text-xl font-bold tracking-tight text-ink">
            Notice a maintenance issue?
          </h2>
          <p className="mt-1 max-w-xl text-sm text-ink-soft">
            Track every ticket you have submitted in one place and follow live
            status updates until resolution.
          </p>
        </div>

        <Link
          href="/dashboard/reporter/report"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-cobalt px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-cobalt-hover"
        >
          Report a Problem
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </section>

      {/* Summary KPI cards */}
      <section aria-label="My complaint summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="My Total Complaints"
            value={summary.total}
            helper="Submitted by your account"
          />
          <StatCard
            label="Pending"
            value={summary.pending}
            helper="Open, assigned, or reopened"
            accent="neon"
          />
          <StatCard
            label="In Progress"
            value={summary.inProgress}
            helper="Active repair or awaiting sign-off"
            accent="grey"
          />
          <StatCard
            label="Resolved"
            value={summary.resolved}
            helper="Resolved & closed"
            accent="cobalt"
          />
        </div>
      </section>

      {/* Recent complaints */}
      <section
        id="complaints"
        className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-cobalt px-6 py-4 text-white">
          <div>
            <h2 className="text-base font-bold text-white">
              My Recent Complaints
            </h2>
            <p className="mt-1 text-xs text-white/85">
              Only complaints submitted by your authenticated account are visible
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-ink bg-neon px-3 py-1 text-xs font-bold text-ink">
              {summary.total} total
            </span>
            <Link
              href="/dashboard/complaints"
              className="rounded-full border border-ink bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-neon"
            >
              View all
            </Link>
          </div>
        </div>
        <div className="p-6">

        {data.recentComplaints.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">
              You have not reported any complaints yet
            </p>
            <p className="mt-1.5 text-xs text-muted">
              When you submit a maintenance request, its ticket ID, priority, and live progress will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {data.recentComplaints.map((c, idx) => (
              <article
                key={c.id}
                className={`rounded-2xl border p-5 transition-colors ${
                  idx % 2 === 0
                    ? "border-neutral-grey bg-white hover:border-cobalt"
                    : "border-neutral-grey bg-surface-grey hover:border-cobalt"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="rounded-lg border border-ink bg-neon px-2 py-0.5 font-mono text-xs font-bold text-ink hover:bg-neon-hover"
                      >
                        {c.ticketCode}
                      </Link>
                      <span className="rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-0.5 text-xs font-semibold text-cobalt">
                        {formatCategoryLabel(c.category)}
                      </span>
                      {c.locationLabel && (
                        <span className="text-xs text-muted">
                          {c.locationLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-base font-semibold text-ink">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="hover:text-cobalt hover:underline"
                      >
                        {c.title}
                      </Link>
                    </h3>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">
                      {c.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={c.priority} />
                    <StatusBadge status={c.status} />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-neutral-grey pt-3 text-xs text-muted">
                  <span>
                    Submitted:{" "}
                    <strong className="font-semibold text-ink">
                      {formatShortDate(c.createdAt)}
                    </strong>
                  </span>
                  <span>
                    Last updated:{" "}
                    <strong className="font-semibold text-ink">
                      {formatShortDate(c.updatedAt)}
                    </strong>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
        </div>
      </section>
    </div>
  );
}
