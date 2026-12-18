"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type {
  ComplaintListFilters,
  DepartmentOption,
  LocationOption,
} from "@/lib/dashboard/complaints";

interface ComplaintsFiltersProps {
  filters: ComplaintListFilters;
  departments: DepartmentOption[];
  locations: LocationOption[];
}

export function ComplaintsFilters({
  filters,
  departments,
  locations,
}: ComplaintsFiltersProps) {
  const router = useRouter();

  const [q, setQ] = useState(filters.q);
  const [status, setStatus] = useState(filters.status);
  const [priority, setPriority] = useState(filters.priority);
  const [category, setCategory] = useState(filters.category);
  const [departmentId, setDepartmentId] = useState(filters.departmentId);
  const [locationId, setLocationId] = useState(filters.locationId);
  const [dateFrom, setDateFrom] = useState(filters.dateFrom);
  const [dateTo, setDateTo] = useState(filters.dateTo);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    if (priority) params.set("priority", priority);
    if (category) params.set("category", category);
    if (departmentId) params.set("department", departmentId);
    if (locationId) params.set("location", locationId);
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    const qs = params.toString();
    router.push(qs ? `/dashboard/complaints?${qs}` : "/dashboard/complaints");
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    setPriority("");
    setCategory("");
    setDepartmentId("");
    setLocationId("");
    setDateFrom("");
    setDateTo("");
    router.push("/dashboard/complaints");
  }

  return (
    <form
      onSubmit={applyFilters}
      className="rounded-3xl border-2 border-ink bg-white p-5 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.12)]"
    >
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label
            htmlFor="filter-q"
            className="block text-xs font-semibold text-ink"
          >
            Search ticket ID or title
          </label>
          <input
            id="filter-q"
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. FF-0001 or leak"
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink placeholder:text-muted/80 focus:border-cobalt focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="filter-status"
            className="block text-xs font-semibold text-ink"
          >
            Status
          </label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="awaiting_confirmation">Awaiting Confirmation</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
            <option value="reopened">Reopened</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-priority"
            className="block text-xs font-semibold text-ink"
          >
            Priority
          </label>
          <select
            id="filter-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-category"
            className="block text-xs font-semibold text-ink"
          >
            Category
          </label>
          <select
            id="filter-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="">All categories</option>
            <option value="plumbing">Plumbing</option>
            <option value="electrical">Electrical</option>
            <option value="hvac">HVAC</option>
            <option value="carpentry">Carpentry</option>
            <option value="it_network">IT &amp; Network</option>
            <option value="housekeeping">Housekeeping</option>
            <option value="security">Security</option>
            <option value="general">General</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-department"
            className="block text-xs font-semibold text-ink"
          >
            Department
          </label>
          <select
            id="filter-department"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-location"
            className="block text-xs font-semibold text-ink"
          >
            Location
          </label>
          <select
            id="filter-location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          >
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-from"
            className="block text-xs font-semibold text-ink"
          >
            Submitted from
          </label>
          <input
            id="filter-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="filter-to"
            className="block text-xs font-semibold text-ink"
          >
            Submitted to
          </label>
          <input
            id="filter-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-neutral-grey bg-white px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-neutral-grey pt-4">
        <button
          type="button"
          onClick={resetFilters}
          className="rounded-full border border-ink bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-neon"
        >
          Reset
        </button>
        <button
          type="submit"
          className="rounded-full bg-cobalt px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover"
        >
          Apply Filters
        </button>
      </div>
    </form>
  );
}
