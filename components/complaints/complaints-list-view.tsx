import Link from "next/link";
import { AuthAlert } from "@/components/auth/auth-alert";
import { ComplaintsFilters } from "@/components/complaints/complaints-filters";
import {
  formatCategoryLabel,
  formatShortDate,
} from "@/components/dashboard/formatters";
import {
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/dashboard/status-badge";
import type { UserRole } from "@/lib/auth/web-auth";
import type {
  ComplaintListFilters,
  ComplaintListResult,
} from "@/lib/dashboard/complaints";

interface ComplaintsListViewProps {
  role: UserRole;
  filters: ComplaintListFilters;
  result: ComplaintListResult;
}

function buildPageHref(filters: ComplaintListFilters, targetPage: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.category) params.set("category", filters.category);
  if (filters.departmentId) params.set("department", filters.departmentId);
  if (filters.locationId) params.set("location", filters.locationId);
  if (filters.dateFrom) params.set("from", filters.dateFrom);
  if (filters.dateTo) params.set("to", filters.dateTo);
  if (targetPage > 1) params.set("page", String(targetPage));
  const qs = params.toString();
  return qs ? `/dashboard/complaints?${qs}` : "/dashboard/complaints";
}

export function ComplaintsListView({
  role,
  filters,
  result,
}: ComplaintsListViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            {role === "admin" &&
              "Search, filter, and review all maintenance complaints across your organization."}
            {role === "reporter" &&
              "View and filter every maintenance complaint submitted by your account."}
            {role === "technician" &&
              "Review complaints currently assigned to your technician queue."}
          </p>
        </div>

        {role === "reporter" && (
          <Link
            href="/dashboard/reporter/report"
            className="inline-flex items-center rounded-full bg-cobalt px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cobalt-hover"
          >
            Report a Problem
          </Link>
        )}
      </div>

      <ComplaintsFilters
        filters={filters}
        departments={result.departments}
        locations={result.locations}
      />

      {result.error ? (
        <AuthAlert variant="error" message={result.error} />
      ) : (
        <section className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink bg-cobalt px-6 py-4 text-white">
            <h2 className="text-base font-bold text-white">
              {result.total} {result.total === 1 ? "Complaint" : "Complaints"} Found
            </h2>
            <span className="rounded-full border border-ink bg-neon px-3 py-0.5 text-xs font-bold text-ink">
              Page {result.page} of {result.totalPages}
            </span>
          </div>
          <div className="p-6">

          {result.complaints.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-6 py-12 text-center">
              <p className="text-sm font-semibold text-ink">
                No matching complaints
              </p>
              <p className="mt-1.5 text-xs text-muted">
                Try clearing your active search or filter criteria, or submit a new complaint if you are a reporter.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-grey bg-surface-grey text-xs text-ink">
                    <th className="py-2.5 pr-3 font-semibold">Ticket</th>
                    <th className="py-2.5 px-3 font-semibold">Complaint</th>
                    {role === "admin" && (
                      <th className="py-2.5 px-3 font-semibold">Reporter</th>
                    )}
                    <th className="py-2.5 px-3 font-semibold">Department / Location</th>
                    <th className="py-2.5 px-3 font-semibold">Priority</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-grey">
                  {result.complaints.map((c) => (
                    <tr
                      key={c.id}
                      className={`align-top ${c.isOverdue ? "bg-error-soft/65" : ""}`}
                    >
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
                          {formatCategoryLabel(c.category)}
                        </p>
                      </td>
                      {role === "admin" && (
                        <td className="py-3.5 px-3 text-xs text-muted">
                          {c.reporterName ?? "—"}
                        </td>
                      )}
                      <td className="py-3.5 px-3 text-xs text-muted">
                        <p>{c.departmentName ?? "Unassigned dept"}</p>
                        <p className="text-muted">
                          {c.locationLabel ?? "No location"}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <PriorityBadge priority={c.priority} />
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={c.status} />
                          {c.assignmentStatus && (
                            <StatusBadge status={c.assignmentStatus} />
                          )}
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

          {result.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-neutral-grey pt-4">
              {result.page > 1 ? (
                <Link
                  href={buildPageHref(filters, result.page - 1)}
                  className="rounded-full border border-ink bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-neon"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-full border border-neutral-grey px-4 py-1.5 text-xs text-muted">
                  Previous
                </span>
              )}

              <span className="text-xs text-muted">
                Page {result.page} of {result.totalPages}
              </span>

              {result.page < result.totalPages ? (
                <Link
                  href={buildPageHref(filters, result.page + 1)}
                  className="rounded-full border border-ink bg-white px-4 py-1.5 text-xs font-semibold text-ink hover:bg-neon"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-full border border-neutral-grey px-4 py-1.5 text-xs text-muted">
                  Next
                </span>
              )}
            </div>
          )}
          </div>
        </section>
      )}
    </div>
  );
}
