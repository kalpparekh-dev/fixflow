import Link from "next/link";
import { AuthAlert } from "@/components/auth/auth-alert";
import { BarBreakdownCard } from "@/components/dashboard/bar-breakdown-card";
import {
  formatCategoryLabel,
  formatShortDate,
} from "@/components/dashboard/formatters";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import type { AdminDashboardData } from "@/lib/dashboard/queries";

interface AdminOverviewProps {
  data: AdminDashboardData;
  organizationName: string;
}

export function AdminOverview({ data, organizationName }: AdminOverviewProps) {
  if (data.error) {
    return <AuthAlert variant="error" message={data.error} />;
  }

  const { summary } = data;

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-ink bg-neon px-6 py-4 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.16)]">
        <div>
          <h2 className="text-sm font-bold text-ink">
            Detailed Trends, SLA Analytics &amp; CSV Reports
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            Inspect date-filtered complaint trends, category bottlenecks, technician turnaround, and export sanitized CSV reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/admin/analytics"
            className="inline-flex items-center rounded-full bg-cobalt px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover"
          >
            Open Analytics
          </Link>
          <Link
            href="/dashboard/admin/members"
            className="inline-flex items-center rounded-full border border-ink bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-cobalt-soft hover:text-cobalt"
          >
            Manage Members
          </Link>
          <Link
            href="/dashboard/admin/settings"
            className="inline-flex items-center rounded-full border border-ink bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-cobalt-soft hover:text-cobalt"
          >
            Organization Settings
          </Link>
        </div>
      </section>

      {/* Summary KPI cards */}
      <section aria-label="Organization summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Complaints"
            value={summary.total}
            helper={
              summary.avgResolutionHours !== null
                ? `Avg resolution: ${summary.avgResolutionHours}h`
                : "All recorded tickets"
            }
          />
          <StatCard
            label="Open Complaints"
            value={summary.open}
            helper="Open & reopened"
            accent="neon"
          />
          <StatCard
            label="In-Progress"
            value={summary.inProgress}
            helper="Assigned & active work"
            accent="grey"
          />
          <StatCard
            label="Resolved"
            value={summary.resolved}
            helper="Resolved & closed"
            accent="cobalt"
          />
          <StatCard
            label="Overdue"
            value={summary.overdue}
            helper="Past department SLA"
            accent={summary.overdue > 0 ? "alert" : "default"}
          />
        </div>
      </section>

      {/* Distributions */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <BarBreakdownCard
          title="Complaint Status Distribution"
          subtitle={`Live status breakdown across ${organizationName}`}
          rows={data.statusDistribution}
          emptyMessage="No complaints recorded yet. Status distribution will appear as tickets are submitted."
          barTone="cobalt"
        />
        <BarBreakdownCard
          title="Complaints by Priority"
          subtitle="Ticket volume across urgency tiers"
          rows={data.priorityDistribution}
          emptyMessage="No complaints recorded yet. Priority breakdown will appear once complaints arrive."
          barTone="ink"
        />
      </section>

      {/* Department summary & Technician workload */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)]">
          <div className="border-b-2 border-ink bg-cobalt-soft px-6 py-4">
            <h2 className="text-base font-bold text-ink">
              Department-wise Complaint Summary
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              Active vs. resolved workload against configured department SLAs
            </p>
          </div>
          <div className="p-6">

          {data.departmentSummary.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-4 py-8 text-center text-sm text-muted">
              No departments configured for this organization yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-grey bg-surface-grey text-xs text-ink">
                    <th className="py-2.5 pr-3 font-semibold">Department</th>
                    <th className="py-2.5 px-2 font-semibold">SLA</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Active</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Resolved</th>
                    <th className="py-2.5 pl-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-grey">
                  {data.departmentSummary.map((dept) => (
                    <tr key={dept.id}>
                      <td className="py-3 pr-3 font-medium text-ink">
                        {dept.name}
                        {dept.code && (
                          <span className="ml-2 rounded-md border border-neutral-grey bg-surface-grey px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            {dept.code}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-mono text-xs text-muted">
                        {dept.slaHours}h
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs font-semibold text-cobalt">
                        {dept.active}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-muted">
                        {dept.resolved}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs font-semibold text-ink">
                        {dept.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)]">
          <div className="border-b-2 border-ink bg-surface-grey px-6 py-4">
            <h2 className="text-base font-bold text-ink">
              Technician Workload Summary
            </h2>
            <p className="mt-1 text-xs text-ink-soft">
              Active technicians and current task counts in {organizationName}
            </p>
          </div>
          <div className="p-6">

          {data.technicianWorkload.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-4 py-8 text-center text-sm text-muted">
              No active technicians in this organization yet. Invite technicians to start assigning tasks.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-grey bg-surface-grey text-xs text-ink">
                    <th className="py-2.5 pr-3 font-semibold">Technician</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Pending</th>
                    <th className="py-2.5 px-2 text-right font-semibold">Active</th>
                    <th className="py-2.5 pl-2 text-right font-semibold">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-grey">
                  {data.technicianWorkload.map((tech) => (
                    <tr key={tech.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-ink">{tech.name}</p>
                        <p className="text-xs text-muted">
                          {tech.departmentName ?? "Unassigned department"}
                        </p>
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-muted">
                        {tech.pendingAcceptance}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs font-semibold text-cobalt">
                        {tech.inProgress}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs text-muted">
                        {tech.completed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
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
              Recent Complaints
            </h2>
            <p className="mt-1 text-xs text-white/85">
              Latest maintenance tickets submitted across {organizationName}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border border-ink bg-neon px-3 py-1 text-xs font-bold text-ink">
              Showing {data.recentComplaints.length} of {summary.total}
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
              No complaints submitted yet
            </p>
            <p className="mt-1.5 text-xs text-muted">
              Once reporters submit maintenance complaints via web, mobile, or QR codes, they will appear here for triage and tracking.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-grey bg-surface-grey text-xs text-ink">
                  <th className="py-2.5 pr-3 font-semibold">Ticket</th>
                  <th className="py-2.5 px-3 font-semibold">Title &amp; Location</th>
                  <th className="py-2.5 px-3 font-semibold">Department</th>
                  <th className="py-2.5 px-3 font-semibold">Priority</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-grey">
                {data.recentComplaints.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="py-3.5 pr-3 font-mono text-xs font-bold text-cobalt whitespace-nowrap">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="underline decoration-cobalt-border underline-offset-4 hover:text-cobalt-hover"
                      >
                        {c.ticketCode}
                      </Link>
                    </td>
                    <td className="py-3.5 px-3">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="font-semibold text-ink hover:text-cobalt hover:underline"
                      >
                        {c.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted">
                        {c.locationLabel ?? "No location tagged"} ·{" "}
                        {formatCategoryLabel(c.category)}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-muted whitespace-nowrap">
                      {c.departmentName ?? "Unassigned"}
                    </td>
                    <td className="py-3.5 px-3">
                      <PriorityBadge priority={c.priority} />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={c.status} />
                        {c.isOverdue && <OverdueBadge />}
                      </div>
                    </td>
                    <td className="py-3.5 pl-3 text-right font-mono text-xs text-muted whitespace-nowrap">
                      {formatShortDate(c.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </section>
    </div>
  );
}
