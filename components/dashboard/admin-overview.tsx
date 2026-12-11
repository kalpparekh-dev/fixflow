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
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-light-grey bg-white px-6 py-4 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]">
        <div>
          <h2 className="text-sm font-semibold text-charcoal">
            Detailed Trends, SLA Analytics &amp; CSV Reports
          </h2>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Inspect date-filtered complaint trends, category bottlenecks, technician turnaround, and export sanitized CSV reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/admin/analytics"
            className="inline-flex items-center rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
          >
            Open Analytics
          </Link>
          <Link
            href="/dashboard/admin/members"
            className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
          >
            Manage Members
          </Link>
          <Link
            href="/dashboard/admin/settings"
            className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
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
            accent="cream"
          />
          <StatCard
            label="In-Progress"
            value={summary.inProgress}
            helper="Assigned & active work"
          />
          <StatCard
            label="Resolved"
            value={summary.resolved}
            helper="Resolved & closed"
            accent="mint"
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
          barTone="sage"
        />
        <BarBreakdownCard
          title="Complaints by Priority"
          subtitle="Ticket volume across urgency tiers"
          rows={data.priorityDistribution}
          emptyMessage="No complaints recorded yet. Priority breakdown will appear once complaints arrive."
          barTone="charcoal"
        />
      </section>

      {/* Department summary & Technician workload */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-4">
            <h2 className="text-base font-semibold text-charcoal">
              Department-wise Complaint Summary
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Active vs. resolved workload against configured department SLAs
            </p>
          </div>

          {data.departmentSummary.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-sm text-charcoal-muted">
              No departments configured for this organization yet.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                    <th className="py-2.5 pr-3 font-medium">Department</th>
                    <th className="py-2.5 px-2 font-medium">SLA</th>
                    <th className="py-2.5 px-2 text-right font-medium">Active</th>
                    <th className="py-2.5 px-2 text-right font-medium">Resolved</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-grey">
                  {data.departmentSummary.map((dept) => (
                    <tr key={dept.id}>
                      <td className="py-3 pr-3 font-medium text-charcoal">
                        {dept.name}
                        {dept.code && (
                          <span className="ml-2 rounded-md bg-ivory px-1.5 py-0.5 font-mono text-[10px] text-charcoal-subtle">
                            {dept.code}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-mono text-xs text-charcoal-muted">
                        {dept.slaHours}h
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal">
                        {dept.active}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal-muted">
                        {dept.resolved}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs font-semibold text-charcoal">
                        {dept.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="border-b border-light-grey pb-4">
            <h2 className="text-base font-semibold text-charcoal">
              Technician Workload Summary
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Active technicians and current task counts in {organizationName}
            </p>
          </div>

          {data.technicianWorkload.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-sm text-charcoal-muted">
              No active technicians in this organization yet. Invite technicians to start assigning tasks.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                    <th className="py-2.5 pr-3 font-medium">Technician</th>
                    <th className="py-2.5 px-2 text-right font-medium">Pending</th>
                    <th className="py-2.5 px-2 text-right font-medium">Active</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-grey">
                  {data.technicianWorkload.map((tech) => (
                    <tr key={tech.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-charcoal">{tech.name}</p>
                        <p className="text-xs text-charcoal-subtle">
                          {tech.departmentName ?? "Unassigned department"}
                        </p>
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs text-charcoal-muted">
                        {tech.pendingAcceptance}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-xs font-semibold text-charcoal">
                        {tech.inProgress}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono text-xs text-charcoal-muted">
                        {tech.completed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
              Recent Complaints
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Latest maintenance tickets submitted across {organizationName}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-ivory px-3 py-1 text-xs font-medium text-charcoal-muted">
              Showing {data.recentComplaints.length} of {summary.total}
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
              No complaints submitted yet
            </p>
            <p className="mt-1.5 text-xs text-charcoal-muted">
              Once reporters submit maintenance complaints via web, mobile, or QR codes, they will appear here for triage and tracking.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                  <th className="py-2.5 pr-3 font-medium">Ticket</th>
                  <th className="py-2.5 px-3 font-medium">Title &amp; Location</th>
                  <th className="py-2.5 px-3 font-medium">Department</th>
                  <th className="py-2.5 px-3 font-medium">Priority</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-grey">
                {data.recentComplaints.map((c) => (
                  <tr key={c.id} className="align-top">
                    <td className="py-3.5 pr-3 font-mono text-xs font-semibold text-charcoal whitespace-nowrap">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="underline decoration-sage/70 underline-offset-4 hover:text-sage-deep"
                      >
                        {c.ticketCode}
                      </Link>
                    </td>
                    <td className="py-3.5 px-3">
                      <Link
                        href={`/dashboard/complaints/${c.id}`}
                        className="font-medium text-charcoal hover:underline"
                      >
                        {c.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-charcoal-subtle">
                        {c.locationLabel ?? "No location tagged"} ·{" "}
                        {formatCategoryLabel(c.category)}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-charcoal-muted whitespace-nowrap">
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
                    <td className="py-3.5 pl-3 text-right font-mono text-xs text-charcoal-subtle whitespace-nowrap">
                      {formatShortDate(c.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
