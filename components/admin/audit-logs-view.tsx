"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import {
  formatCategoryLabel,
  formatShortDateTime,
} from "@/components/dashboard/formatters";
import { RoleBadge } from "@/components/dashboard/status-badge";
import type {
  AuditLogFilter,
  AuditLogItem,
  AuditLogQueryResult,
} from "@/lib/audit/audit-logs";

interface AuditLogsViewProps {
  organizationName: string;
  filter: AuditLogFilter;
  initialResult: AuditLogQueryResult;
}

const CATEGORY_OPTIONS = [
  { value: "", label: "All Categories" },
  { value: "organization", label: "Organization" },
  { value: "member", label: "Members" },
  { value: "invitation", label: "Invitations" },
  { value: "department", label: "Departments" },
  { value: "location", label: "Locations & QR" },
  { value: "administration", label: "Administration" },
] as const;

const CATEGORY_BADGE_STYLES: Record<string, string> = {
  organization: "border-ink bg-neon text-ink font-semibold",
  member: "border-cobalt-border bg-cobalt-soft text-cobalt font-semibold",
  invitation: "border-cobalt bg-cobalt text-white font-semibold",
  department: "border-neutral-grey bg-surface-grey text-ink",
  location: "border-neutral-grey bg-white text-ink",
  administration: "border-error-border bg-error-soft text-error-ink font-semibold",
};

function formatMetaValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (Array.isArray(val)) return val.map((v) => String(v)).join(", ");
  return String(val);
}

function buildAuditUrl(params: {
  q?: string;
  category?: string;
  from?: string | null;
  to?: string | null;
  page?: number;
}): string {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.category) qs.set("category", params.category);
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  if (params.page && params.page > 1) qs.set("page", String(params.page));
  const query = qs.toString();
  return query
    ? `/dashboard/admin/audit-logs?${query}`
    : "/dashboard/admin/audit-logs";
}

export function AuditLogsView({
  organizationName,
  filter,
  initialResult,
}: AuditLogsViewProps) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(filter.q);
  const [category, setCategory] = useState<string>(filter.category);
  const [fromDate, setFromDate] = useState(filter.fromDate ?? "");
  const [toDate, setToDate] = useState(filter.toDate ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const { logs, pagination, error } = initialResult;

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (fromDate && toDate && fromDate > toDate) {
      setFormError("Start date cannot be after end date.");
      return;
    }

    router.push(
      buildAuditUrl({
        q: searchText,
        category,
        from: fromDate || null,
        to: toDate || null,
        page: 1,
      })
    );
  }

  function clearFilters() {
    setSearchText("");
    setCategory("");
    setFromDate("");
    setToDate("");
    setFormError(null);
    router.push("/dashboard/admin/audit-logs");
  }

  function goToPage(nextPage: number) {
    router.push(
      buildAuditUrl({
        q: filter.q,
        category: filter.category,
        from: filter.fromDate,
        to: filter.toDate,
        page: nextPage,
      })
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-neutral-grey pb-3">
          <div>
            <h2 className="text-base font-bold text-ink">
              Filter Audit Trail
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Append-only administrative &amp; security activity log for{" "}
              {organizationName} (newest first, UTC timestamps).
            </p>
          </div>
          <span className="rounded-full border border-ink bg-neon px-3 py-1 font-mono text-xs font-bold text-ink">
            {pagination.total} event{pagination.total === 1 ? "" : "s"}
          </span>
        </div>

        <form
          onSubmit={applyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search action, resource, or summary..."
            aria-label="Search audit logs"
            className="rounded-2xl border border-neutral-grey bg-white px-3.5 py-2 text-xs text-ink placeholder:text-muted focus:border-cobalt focus:outline-none"
          />

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by action category"
            className="rounded-2xl border border-neutral-grey bg-white px-3 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date (UTC)"
            className="rounded-2xl border border-neutral-grey bg-white px-3 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date (UTC)"
            className="rounded-2xl border border-neutral-grey bg-white px-3 py-2 text-xs text-ink focus:border-cobalt focus:outline-none"
          />

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 rounded-full bg-cobalt px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-full border border-ink bg-white px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:bg-neon"
            >
              Reset
            </button>
          </div>
        </form>

        {(formError || filter.validationError || error) && (
          <AuthAlert
            variant="error"
            message={formError ?? filter.validationError ?? error ?? ""}
          />
        )}
      </section>

      {/* Audit Log Entries */}
      <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.12)]">
        {logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-6 py-12 text-center">
            <p className="text-sm font-semibold text-ink">
              No audit events match the active filters
            </p>
            <p className="mt-1.5 text-xs text-muted">
              Administrative changes to organization settings, members, invitations, departments, and locations appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <ul className="space-y-3">
              {logs.map((item: AuditLogItem, idx: number) => {
                const badgeClass =
                  CATEGORY_BADGE_STYLES[item.actionCategory] ??
                  "border-neutral-grey bg-surface-grey text-ink";
                const metaEntries = Object.entries(item.metadata).filter(
                  ([, val]) => val !== null && val !== undefined && val !== ""
                );

                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      idx % 2 === 0
                        ? "border-neutral-grey bg-white"
                        : "border-neutral-grey bg-surface-grey"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeClass}`}
                        >
                          {formatCategoryLabel(item.actionCategory)}
                        </span>
                        <span className="rounded-lg border border-cobalt-border bg-cobalt-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-cobalt">
                          {item.action}
                        </span>
                        <span className="text-[11px] text-muted">
                          Resource:{" "}
                          <strong className="font-semibold text-ink">
                            {formatCategoryLabel(item.resourceType)}
                          </strong>
                        </span>
                      </div>

                      <span className="font-mono text-[11px] text-muted">
                        {formatShortDateTime(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-ink">
                      {item.summary}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted">
                          Actor:{" "}
                          <strong className="text-ink">
                            {item.actorLabel}
                          </strong>
                        </span>
                        {item.isSystemGenerated ? (
                          <span className="rounded-full border border-neutral-grey bg-white px-2 py-0.5 text-[10px] font-semibold text-muted uppercase">
                            System-Generated
                          </span>
                        ) : item.actorRole ? (
                          <RoleBadge role={item.actorRole} />
                        ) : null}
                      </div>

                      {item.resourceId && (
                        <span className="font-mono text-[10px] text-muted">
                          ID: {item.resourceId.slice(0, 8)}…
                        </span>
                      )}
                    </div>

                    {metaEntries.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {metaEntries.map(([key, val]) => (
                          <span
                            key={key}
                            className="rounded-xl border border-neutral-grey bg-white px-2.5 py-1 text-[11px] text-muted"
                          >
                            <span className="font-semibold text-ink">
                              {key}:
                            </span>{" "}
                            {formatMetaValue(val)}
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {pagination.totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-grey pt-4 text-xs">
                <span className="text-muted">
                  Page {pagination.page} of {pagination.totalPages} (
                  {pagination.total} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => goToPage(pagination.page - 1)}
                    className="rounded-full border border-ink bg-white px-3.5 py-1.5 font-semibold text-ink hover:bg-neon disabled:opacity-45"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => goToPage(pagination.page + 1)}
                    className="rounded-full border border-ink bg-white px-3.5 py-1.5 font-semibold text-ink hover:bg-neon disabled:opacity-45"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
