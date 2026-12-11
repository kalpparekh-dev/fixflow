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
          <p className="text-sm text-charcoal-muted">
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
            className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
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
        <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-grey pb-4">
            <h2 className="text-base font-semibold text-charcoal">
              {result.total} {result.total === 1 ? "Complaint" : "Complaints"} Found
            </h2>
            <span className="text-xs text-charcoal-subtle">
              Page {result.page} of {result.totalPages}
            </span>
          </div>

          {result.complaints.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-6 py-12 text-center">
              <p className="text-sm font-semibold text-charcoal">
                No matching complaints
              </p>
              <p className="mt-1.5 text-xs text-charcoal-muted">
                Try clearing your active search or filter criteria, or submit a new complaint if you are a reporter.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-light-grey text-xs text-charcoal-subtle">
                    <th className="py-2.5 pr-3 font-medium">Ticket</th>
                    <th className="py-2.5 px-3 font-medium">Complaint</th>
                    {role === "admin" && (
                      <th className="py-2.5 px-3 font-medium">Reporter</th>
                    )}
                    <th className="py-2.5 px-3 font-medium">Department / Location</th>
                    <th className="py-2.5 px-3 font-medium">Priority</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-grey">
                  {result.complaints.map((c) => (
                    <tr
                      key={c.id}
                      className={`align-top ${c.isOverdue ? "bg-[#FBF4F4]/35" : ""}`}
                    >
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
                          {formatCategoryLabel(c.category)}
                        </p>
                      </td>
                      {role === "admin" && (
                        <td className="py-3.5 px-3 text-xs text-charcoal-muted">
                          {c.reporterName ?? "—"}
                        </td>
                      )}
                      <td className="py-3.5 px-3 text-xs text-charcoal-muted">
                        <p>{c.departmentName ?? "Unassigned dept"}</p>
                        <p className="text-charcoal-subtle">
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
                      <td className="py-3.5 pl-3 text-right font-mono text-xs text-charcoal-subtle whitespace-nowrap">
                        {formatShortDate(c.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {result.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-light-grey pt-4">
              {result.page > 1 ? (
                <Link
                  href={buildPageHref(filters, result.page - 1)}
                  className="rounded-full border border-light-grey bg-ivory px-4 py-1.5 text-xs font-medium text-charcoal hover:border-sage hover:bg-cream"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-full border border-light-grey/60 px-4 py-1.5 text-xs text-charcoal-subtle">
                  Previous
                </span>
              )}

              <span className="text-xs text-charcoal-muted">
                Page {result.page} of {result.totalPages}
              </span>

              {result.page < result.totalPages ? (
                <Link
                  href={buildPageHref(filters, result.page + 1)}
                  className="rounded-full border border-light-grey bg-ivory px-4 py-1.5 text-xs font-medium text-charcoal hover:border-sage hover:bg-cream"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-full border border-light-grey/60 px-4 py-1.5 text-xs text-charcoal-subtle">
                  Next
                </span>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
