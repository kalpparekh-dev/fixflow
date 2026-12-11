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
      <section className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-sage/60 bg-pale-mint/55 p-6 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex rounded-full border border-sage bg-white px-3 py-0.5 text-xs font-semibold text-charcoal">
            Reporter Workspace
          </span>
          <h2 className="mt-2.5 text-xl font-semibold tracking-tight text-charcoal">
            Notice a maintenance issue?
          </h2>
          <p className="mt-1 max-w-xl text-sm text-charcoal-muted">
            Track every ticket you have submitted in one place and follow live
            status updates until resolution.
          </p>
        </div>

        <Link
          href="/dashboard/reporter/report"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-medium text-white shadow-xs transition-colors hover:bg-charcoal/90"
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
            accent="cream"
          />
          <StatCard
            label="In Progress"
            value={summary.inProgress}
            helper="Active repair or awaiting sign-off"
          />
          <StatCard
            label="Resolved"
            value={summary.resolved}
            helper="Resolved & closed"
            accent="mint"
          />
        </div>
      </section>

      {/* Recent complaints */}
      <section
        id="complaints"
        className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-grey pb-4">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              My Recent Complaints
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Only complaints submitted by your authenticated account are visible
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-ivory px-3 py-1 text-xs font-medium text-charcoal-muted">
              {summary.total} total
            </span>
            <Link
              href="/dashboard/complaints"
              className="rounded-full border border-light-grey bg-ivory px-3.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
            >
              View all
            </Link>
          </div>
        </div>

        {data.recentComplaints.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-6 py-12 text-center">
            <p className="text-sm font-semibold text-charcoal">
              You have not reported any complaints yet
            </p>
            <p className="mt-1.5 text-xs text-charcoal-muted">
              When you submit a maintenance request, its ticket ID, priority, and live progress will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {data.recentComplaints.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-light-grey bg-ivory/45 p-5 transition-colors hover:border-sage/70"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="rounded-lg border border-light-grey bg-white px-2 py-0.5 font-mono text-xs font-semibold text-charcoal hover:border-sage"
                      >
                        {c.ticketCode}
                      </Link>
                      <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-medium text-charcoal">
                        {formatCategoryLabel(c.category)}
                      </span>
                      {c.locationLabel && (
                        <span className="text-xs text-charcoal-subtle">
                          {c.locationLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2.5 text-base font-semibold text-charcoal">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="hover:underline"
                      >
                        {c.title}
                      </Link>
                    </h3>
                    <p className="mt-1 line-clamp-2 text-sm text-charcoal-muted">
                      {c.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={c.priority} />
                    <StatusBadge status={c.status} />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-light-grey pt-3 text-xs text-charcoal-subtle">
                  <span>
                    Submitted:{" "}
                    <strong className="font-medium text-charcoal-muted">
                      {formatShortDate(c.createdAt)}
                    </strong>
                  </span>
                  <span>
                    Last updated:{" "}
                    <strong className="font-medium text-charcoal-muted">
                      {formatShortDate(c.updatedAt)}
                    </strong>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
