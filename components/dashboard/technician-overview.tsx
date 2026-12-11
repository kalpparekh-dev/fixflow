import Link from "next/link";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDate } from "@/components/dashboard/formatters";
import { PendingAssignmentCard } from "@/components/dashboard/pending-assignment-card";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import type { TechnicianDashboardData } from "@/lib/dashboard/queries";

interface TechnicianOverviewProps {
  data: TechnicianDashboardData;
}

export function TechnicianOverview({ data }: TechnicianOverviewProps) {
  if (data.error) {
    return <AuthAlert variant="error" message={data.error} />;
  }

  const { summary } = data;
  const pendingTasks = data.tasks.filter(
    (task) =>
      task.assignmentStatus === "pending" &&
      task.complaintStatus !== "resolved" &&
      task.complaintStatus !== "closed"
  );

  return (
    <div className="space-y-8">
      {/* Summary KPI cards */}
      <section aria-label="Technician task summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Assigned"
            value={summary.totalAssigned}
            helper="Active tasks in your queue"
          />
          <StatCard
            label="Pending Acceptance"
            value={summary.pendingAcceptance}
            helper="Awaiting your response"
            accent="cream"
          />
          <StatCard
            label="Accepted / In Progress"
            value={summary.acceptedOrInProgress}
            helper="Ongoing repair work"
          />
          <StatCard
            label="Resolved"
            value={summary.resolved}
            helper="Completed assignments"
            accent="mint"
          />
        </div>
      </section>

      {pendingTasks.length > 0 && (
        <section
          aria-label="Pending assignments awaiting response"
          className="rounded-3xl border border-sage/70 bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-grey pb-3">
            <div>
              <h2 className="text-base font-semibold text-charcoal">
                Pending Assignments ({pendingTasks.length})
              </h2>
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Accept tasks to start repair work or decline so an admin can reassign them.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pendingTasks.map((task) => (
              <PendingAssignmentCard key={task.assignmentId} task={task} />
            ))}
          </div>
        </section>
      )}

      {/* Assigned complaints */}
      <section
        id="complaints"
        className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-grey pb-4">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Assigned Complaints
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Only active tasks assigned to your technician account are shown
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-ivory px-3 py-1 text-xs font-medium text-charcoal-muted">
              {data.tasks.length} active
            </span>
            <Link
              href="/dashboard/complaints"
              className="rounded-full border border-light-grey bg-ivory px-3.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
            >
              View all
            </Link>
          </div>
        </div>

        {data.tasks.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-6 py-12 text-center">
            <p className="text-sm font-semibold text-charcoal">
              No active assignments in your queue
            </p>
            <p className="mt-1.5 text-xs text-charcoal-muted">
              When an organization admin assigns a maintenance ticket to you, it will appear here with location, priority, and SLA due dates.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                  <th className="py-2.5 pr-3 font-medium">Ticket</th>
                  <th className="py-2.5 px-3 font-medium">Complaint &amp; Location</th>
                  <th className="py-2.5 px-3 font-medium">Priority</th>
                  <th className="py-2.5 px-3 font-medium">Assigned</th>
                  <th className="py-2.5 px-3 font-medium">Due / SLA</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-grey">
                {data.tasks.map((task) => (
                  <tr
                    key={task.assignmentId}
                    className={`align-top ${
                      task.isOverdue ? "bg-[#FBF4F4]/45" : ""
                    }`}
                  >
                    <td className="py-3.5 pr-3 font-mono text-xs font-semibold text-charcoal whitespace-nowrap">
                      <Link
                        href={`/dashboard/complaints/${task.complaintId}`}
                        className="underline decoration-sage/70 underline-offset-4 hover:text-sage-deep"
                      >
                        {task.ticketCode}
                      </Link>
                    </td>
                    <td className="py-3.5 px-3">
                      <Link
                        href={`/dashboard/complaints/${task.complaintId}`}
                        className="font-medium text-charcoal hover:underline"
                      >
                        {task.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-charcoal-subtle">
                        {task.locationLabel ?? "No location tagged"}
                      </p>
                    </td>
                    <td className="py-3.5 px-3">
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs text-charcoal-muted whitespace-nowrap">
                      {formatShortDate(task.assignedAt)}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span className="font-mono text-xs text-charcoal-muted">
                          {formatShortDate(task.dueAt)}
                        </span>
                        {task.isOverdue && <OverdueBadge />}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={task.assignmentStatus} />
                        <span className="text-[11px] text-charcoal-subtle">
                          Ticket: {task.complaintStatus.replace(/_/g, " ")}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <Link
                        href={`/dashboard/technician/tasks/${task.assignmentId}`}
                        className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-3.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/60"
                      >
                        Open Task
                      </Link>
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
