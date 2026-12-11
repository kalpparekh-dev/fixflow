import { createClient } from "@/lib/supabase/server";

export type AnalyticsDatePreset =
  | "7d"
  | "30d"
  | "90d"
  | "year"
  | "all"
  | "custom";

export type AnalyticsGranularity = "day" | "week" | "month";

export interface ResolvedAnalyticsFilter {
  preset: AnalyticsDatePreset;
  granularity: AnalyticsGranularity;
  fromDate: string | null; // YYYY-MM-DD UTC
  toDate: string | null; // YYYY-MM-DD UTC
  startAt: string | null; // ISO UTC inclusive lower bound
  endExclusive: string | null; // ISO UTC exclusive upper bound
  label: string;
  validationError: string | null;
}

export interface AnalyticsOverviewMetrics {
  total: number;
  open: number;
  assigned: number;
  inProgress: number;
  awaitingConfirmation: number;
  resolved: number;
  closed: number;
  reopened: number;
  overdue: number;
}

export interface AnalyticsTrendPoint {
  bucketStart: string;
  createdCount: number;
}

export interface AnalyticsCategoryRow {
  category: string;
  total: number;
  unresolved: number;
  resolved: number;
  overdue: number;
}

export interface AnalyticsPriorityRow {
  priority: string;
  total: number;
  unresolved: number;
}

export interface AnalyticsDepartmentRow {
  departmentId: string;
  name: string;
  code: string | null;
  slaHours: number | null;
  isActive: boolean;
  total: number;
  open: number;
  resolved: number;
  overdue: number;
  resolvedSampleCount: number;
  avgResolutionHours: number | null;
}

export interface AnalyticsTechnicianRow {
  technicianId: string;
  name: string;
  departmentName: string | null;
  totalAssignments: number;
  pendingAssignments: number;
  acceptedAssignments: number;
  completedAssignments: number;
  declinedOrReassigned: number;
  overdueActiveAssignments: number;
  completedSampleCount: number;
  avgCompletionHours: number | null;
}

export interface AnalyticsResolutionMetrics {
  totalComplaints: number;
  resolvedOrClosedCount: number;
  closedCount: number;
  awaitingConfirmationCount: number;
  currentlyReopenedCount: number;
  everReopenedCount: number;
  resolutionRatePct: number | null;
  resolvedDurationSampleCount: number;
  avgResolutionHours: number | null;
  eligibleForVerificationCount: number;
  feedbackCount: number;
  avgRating: number | null;
  confirmedResolvedCount: number;
  reportedUnresolvedCount: number;
  verificationRatePct: number | null;
}

export interface AdminAnalyticsData {
  overview: AnalyticsOverviewMetrics;
  trends: AnalyticsTrendPoint[];
  categories: AnalyticsCategoryRow[];
  priorities: AnalyticsPriorityRow[];
  departments: AnalyticsDepartmentRow[];
  technicians: AnalyticsTechnicianRow[];
  resolution: AnalyticsResolutionMetrics;
  error: string | null;
}

const VALID_PRESETS = new Set<AnalyticsDatePreset>([
  "7d",
  "30d",
  "90d",
  "year",
  "all",
  "custom",
]);

const VALID_GRANULARITIES = new Set<AnalyticsGranularity>([
  "day",
  "week",
  "month",
]);

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidUtcDateString(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!ISO_DATE_PATTERN.test(trimmed)) return false;

  const [yStr, mStr, dStr] = trimmed.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 2000 ||
    year > 2100
  ) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function addUtcDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function toUtcStartIso(dateStr: string): string {
  return `${dateStr}T00:00:00.000Z`;
}

export function toUtcEndExclusiveIso(dateStr: string): string {
  return `${addUtcDays(dateStr, 1)}T00:00:00.000Z`;
}

export function resolveAnalyticsDateFilter(input: {
  range?: unknown;
  from?: unknown;
  to?: unknown;
  granularity?: unknown;
  now?: Date;
}): ResolvedAnalyticsFilter {
  const now = input.now ?? new Date();
  const todayUtc = now.toISOString().slice(0, 10);
  const currentYear = todayUtc.slice(0, 4);

  const rawPreset =
    typeof input.range === "string" ? input.range.trim().toLowerCase() : "";
  const preset: AnalyticsDatePreset = VALID_PRESETS.has(
    rawPreset as AnalyticsDatePreset
  )
    ? (rawPreset as AnalyticsDatePreset)
    : "30d";

  const rawGranularity =
    typeof input.granularity === "string"
      ? input.granularity.trim().toLowerCase()
      : "";
  const defaultGranularity: AnalyticsGranularity =
    preset === "year" || preset === "all" ? "month" : "day";
  const granularity: AnalyticsGranularity = VALID_GRANULARITIES.has(
    rawGranularity as AnalyticsGranularity
  )
    ? (rawGranularity as AnalyticsGranularity)
    : defaultGranularity;

  if (preset === "all") {
    return {
      preset: "all",
      granularity,
      fromDate: null,
      toDate: null,
      startAt: null,
      endExclusive: null,
      label: "All recorded history (UTC)",
      validationError: null,
    };
  }

  if (preset === "7d") {
    const fromDate = addUtcDays(todayUtc, -6);
    return {
      preset,
      granularity,
      fromDate,
      toDate: todayUtc,
      startAt: toUtcStartIso(fromDate),
      endExclusive: toUtcEndExclusiveIso(todayUtc),
      label: `Last 7 days (${fromDate} to ${todayUtc} UTC)`,
      validationError: null,
    };
  }

  if (preset === "90d") {
    const fromDate = addUtcDays(todayUtc, -89);
    return {
      preset,
      granularity,
      fromDate,
      toDate: todayUtc,
      startAt: toUtcStartIso(fromDate),
      endExclusive: toUtcEndExclusiveIso(todayUtc),
      label: `Last 90 days (${fromDate} to ${todayUtc} UTC)`,
      validationError: null,
    };
  }

  if (preset === "year") {
    const fromDate = `${currentYear}-01-01`;
    return {
      preset,
      granularity,
      fromDate,
      toDate: todayUtc,
      startAt: toUtcStartIso(fromDate),
      endExclusive: toUtcEndExclusiveIso(todayUtc),
      label: `This year (${fromDate} to ${todayUtc} UTC)`,
      validationError: null,
    };
  }

  if (preset === "custom") {
    const rawFrom = typeof input.from === "string" ? input.from.trim() : "";
    const rawTo = typeof input.to === "string" ? input.to.trim() : "";

    if (!isValidUtcDateString(rawFrom) || !isValidUtcDateString(rawTo)) {
      const fallbackFrom = addUtcDays(todayUtc, -29);
      return {
        preset: "30d",
        granularity,
        fromDate: fallbackFrom,
        toDate: todayUtc,
        startAt: toUtcStartIso(fallbackFrom),
        endExclusive: toUtcEndExclusiveIso(todayUtc),
        label: `Last 30 days (${fallbackFrom} to ${todayUtc} UTC)`,
        validationError:
          "Custom date range requires valid YYYY-MM-DD start and end dates. Showing Last 30 days instead.",
      };
    }

    if (rawFrom > rawTo) {
      const fallbackFrom = addUtcDays(todayUtc, -29);
      return {
        preset: "30d",
        granularity,
        fromDate: fallbackFrom,
        toDate: todayUtc,
        startAt: toUtcStartIso(fallbackFrom),
        endExclusive: toUtcEndExclusiveIso(todayUtc),
        label: `Last 30 days (${fallbackFrom} to ${todayUtc} UTC)`,
        validationError:
          "Start date cannot be after end date. Showing Last 30 days instead.",
      };
    }

    return {
      preset: "custom",
      granularity,
      fromDate: rawFrom,
      toDate: rawTo,
      startAt: toUtcStartIso(rawFrom),
      endExclusive: toUtcEndExclusiveIso(rawTo),
      label: `Custom range (${rawFrom} to ${rawTo} UTC)`,
      validationError: null,
    };
  }

  const fromDate = addUtcDays(todayUtc, -29);
  return {
    preset: "30d",
    granularity,
    fromDate,
    toDate: todayUtc,
    startAt: toUtcStartIso(fromDate),
    endExclusive: toUtcEndExclusiveIso(todayUtc),
    label: `Last 30 days (${fromDate} to ${todayUtc} UTC)`,
    validationError: null,
  };
}

function asInt(val: unknown): number {
  return typeof val === "number" && Number.isFinite(val) ? Math.trunc(val) : 0;
}

function asNullableNumber(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : fallback;
}

function emptyAnalytics(error: string | null): AdminAnalyticsData {
  return {
    overview: {
      total: 0,
      open: 0,
      assigned: 0,
      inProgress: 0,
      awaitingConfirmation: 0,
      resolved: 0,
      closed: 0,
      reopened: 0,
      overdue: 0,
    },
    trends: [],
    categories: [],
    priorities: [
      { priority: "urgent", total: 0, unresolved: 0 },
      { priority: "high", total: 0, unresolved: 0 },
      { priority: "medium", total: 0, unresolved: 0 },
      { priority: "low", total: 0, unresolved: 0 },
    ],
    departments: [],
    technicians: [],
    resolution: {
      totalComplaints: 0,
      resolvedOrClosedCount: 0,
      closedCount: 0,
      awaitingConfirmationCount: 0,
      currentlyReopenedCount: 0,
      everReopenedCount: 0,
      resolutionRatePct: null,
      resolvedDurationSampleCount: 0,
      avgResolutionHours: null,
      eligibleForVerificationCount: 0,
      feedbackCount: 0,
      avgRating: null,
      confirmedResolvedCount: 0,
      reportedUnresolvedCount: 0,
      verificationRatePct: null,
    },
    error,
  };
}

export function parseAdminAnalyticsRpcPayload(raw: unknown): AdminAnalyticsData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return emptyAnalytics("Invalid analytics response received from database.");
  }

  const obj = raw as Record<string, unknown>;
  const ov = (obj.overview ?? {}) as Record<string, unknown>;
  const res = (obj.resolution ?? {}) as Record<string, unknown>;

  const trendsRaw = Array.isArray(obj.trends) ? obj.trends : [];
  const categoriesRaw = Array.isArray(obj.categories) ? obj.categories : [];
  const prioritiesRaw = Array.isArray(obj.priorities) ? obj.priorities : [];
  const departmentsRaw = Array.isArray(obj.departments) ? obj.departments : [];
  const techniciansRaw = Array.isArray(obj.technicians) ? obj.technicians : [];

  return {
    overview: {
      total: asInt(ov.total),
      open: asInt(ov.open),
      assigned: asInt(ov.assigned),
      inProgress: asInt(ov.inProgress),
      awaitingConfirmation: asInt(ov.awaitingConfirmation),
      resolved: asInt(ov.resolved),
      closed: asInt(ov.closed),
      reopened: asInt(ov.reopened),
      overdue: asInt(ov.overdue),
    },
    trends: trendsRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        bucketStart: asString(row.bucketStart),
        createdCount: asInt(row.createdCount),
      };
    }),
    categories: categoriesRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        category: asString(row.category, "general"),
        total: asInt(row.total),
        unresolved: asInt(row.unresolved),
        resolved: asInt(row.resolved),
        overdue: asInt(row.overdue),
      };
    }),
    priorities: prioritiesRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        priority: asString(row.priority, "medium"),
        total: asInt(row.total),
        unresolved: asInt(row.unresolved),
      };
    }),
    departments: departmentsRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        departmentId: asString(row.departmentId),
        name: asString(row.name, "Department"),
        code: typeof row.code === "string" ? row.code : null,
        slaHours: asNullableNumber(row.slaHours),
        isActive: typeof row.isActive === "boolean" ? row.isActive : true,
        total: asInt(row.total),
        open: asInt(row.open),
        resolved: asInt(row.resolved),
        overdue: asInt(row.overdue),
        resolvedSampleCount: asInt(row.resolvedSampleCount),
        avgResolutionHours: asNullableNumber(row.avgResolutionHours),
      };
    }),
    technicians: techniciansRaw.map((item) => {
      const row = (item ?? {}) as Record<string, unknown>;
      return {
        technicianId: asString(row.technicianId),
        name: asString(row.name, "Technician"),
        departmentName:
          typeof row.departmentName === "string" ? row.departmentName : null,
        totalAssignments: asInt(row.totalAssignments),
        pendingAssignments: asInt(row.pendingAssignments),
        acceptedAssignments: asInt(row.acceptedAssignments),
        completedAssignments: asInt(row.completedAssignments),
        declinedOrReassigned: asInt(row.declinedOrReassigned),
        overdueActiveAssignments: asInt(row.overdueActiveAssignments),
        completedSampleCount: asInt(row.completedSampleCount),
        avgCompletionHours: asNullableNumber(row.avgCompletionHours),
      };
    }),
    resolution: {
      totalComplaints: asInt(res.totalComplaints),
      resolvedOrClosedCount: asInt(res.resolvedOrClosedCount),
      closedCount: asInt(res.closedCount),
      awaitingConfirmationCount: asInt(res.awaitingConfirmationCount),
      currentlyReopenedCount: asInt(res.currentlyReopenedCount),
      everReopenedCount: asInt(res.everReopenedCount),
      resolutionRatePct: asNullableNumber(res.resolutionRatePct),
      resolvedDurationSampleCount: asInt(res.resolvedDurationSampleCount),
      avgResolutionHours: asNullableNumber(res.avgResolutionHours),
      eligibleForVerificationCount: asInt(res.eligibleForVerificationCount),
      feedbackCount: asInt(res.feedbackCount),
      avgRating: asNullableNumber(res.avgRating),
      confirmedResolvedCount: asInt(res.confirmedResolvedCount),
      reportedUnresolvedCount: asInt(res.reportedUnresolvedCount),
      verificationRatePct: asNullableNumber(res.verificationRatePct),
    },
    error: null,
  };
}

export async function getAdminAnalyticsData(
  filter: ResolvedAnalyticsFilter
): Promise<AdminAnalyticsData> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_admin_complaint_analytics", {
    p_start_at: filter.startAt ?? undefined,
    p_end_exclusive: filter.endExclusive ?? undefined,
    p_granularity: filter.granularity,
  });

  if (error) {
    return emptyAnalytics(
      "Unable to load analytics metrics from Supabase right now."
    );
  }

  return parseAdminAnalyticsRpcPayload(data);
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and
 * applies RFC 4180 CSV quoting.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }

  let str = String(value);
  if (str.length === 0) {
    return "";
  }

  // Neutralize formula triggers even if preceded by whitespace/control chars
  const trimmedStart = str.replace(/^[\t\r\n ]+/, "");
  const hasFormulaTrigger =
    /^[=+\-@\t\r]/.test(str) ||
    (trimmedStart.length > 0 && /^[=+\-@]/.test(trimmedStart));

  if (hasFormulaTrigger) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str) || hasFormulaTrigger) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}
