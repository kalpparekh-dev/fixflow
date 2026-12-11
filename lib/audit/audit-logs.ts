import {
  isValidUtcDateString,
  toUtcEndExclusiveIso,
  toUtcStartIso,
} from "@/lib/analytics/admin-analytics";
import { createClient } from "@/lib/supabase/server";

export type AuditActionCategory =
  | "organization"
  | "member"
  | "invitation"
  | "department"
  | "location"
  | "administration";

export const VALID_AUDIT_CATEGORIES = new Set<AuditActionCategory>([
  "organization",
  "member",
  "invitation",
  "department",
  "location",
  "administration",
]);

export interface AuditLogFilter {
  q: string;
  category: AuditActionCategory | "";
  fromDate: string | null;
  toDate: string | null;
  page: number;
  pageSize: number;
  validationError: string | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  actionCategory: string;
  resourceType: string;
  resourceId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  actorLabel: string;
  actorRole: string | null;
  isSystemGenerated: boolean;
  createdAt: string;
}

export interface AuditLogQueryResult {
  logs: AuditLogItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  error: string | null;
}

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_,()]/g, (ch) => `\\${ch}`);
}

export function resolveAuditLogFilters(input: {
  q?: unknown;
  category?: unknown;
  from?: unknown;
  to?: unknown;
  page?: unknown;
  pageSize?: unknown;
}): AuditLogFilter {
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 80) : "";

  const rawCategory =
    typeof input.category === "string"
      ? input.category.trim().toLowerCase()
      : "";
  const category: AuditActionCategory | "" = VALID_AUDIT_CATEGORIES.has(
    rawCategory as AuditActionCategory
  )
    ? (rawCategory as AuditActionCategory)
    : "";

  const rawFrom = typeof input.from === "string" ? input.from.trim() : "";
  const rawTo = typeof input.to === "string" ? input.to.trim() : "";

  let validationError: string | null = null;
  let fromDate: string | null = null;
  let toDate: string | null = null;

  if (rawFrom) {
    if (isValidUtcDateString(rawFrom)) {
      fromDate = rawFrom;
    } else {
      validationError = "Invalid start date format (expected YYYY-MM-DD).";
    }
  }
  if (rawTo) {
    if (isValidUtcDateString(rawTo)) {
      toDate = rawTo;
    } else {
      validationError = "Invalid end date format (expected YYYY-MM-DD).";
    }
  }
  if (fromDate && toDate && fromDate > toDate) {
    validationError = "Start date cannot be after end date.";
    fromDate = null;
    toDate = null;
  }

  const parsedPage = Number(input.page ?? "1");
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedSize = Number(input.pageSize ?? "25");
  const pageSize =
    Number.isInteger(parsedSize) && parsedSize >= 10 && parsedSize <= 50
      ? parsedSize
      : 25;

  return {
    q,
    category,
    fromDate,
    toDate,
    page,
    pageSize,
    validationError,
  };
}

export async function getOrganizationAuditLogs(
  organizationId: string,
  filter: AuditLogFilter
): Promise<AuditLogQueryResult> {
  const supabase = await createClient();
  const offset = (filter.page - 1) * filter.pageSize;
  const endOffset = offset + filter.pageSize - 1;

  let query = supabase
    .from("organization_audit_logs")
    .select(
      "id, actor_user_id, action, action_category, resource_type, resource_id, summary, metadata, created_at",
      { count: "exact" }
    )
    .eq("organization_id", organizationId);

  if (filter.category) {
    query = query.eq("action_category", filter.category);
  }
  if (filter.fromDate) {
    query = query.gte("created_at", toUtcStartIso(filter.fromDate));
  }
  if (filter.toDate) {
    query = query.lt("created_at", toUtcEndExclusiveIso(filter.toDate));
  }
  if (filter.q) {
    const pattern = `%${escapeLikePattern(filter.q)}%`;
    query = query.or(
      `action.ilike.${pattern},resource_type.ilike.${pattern},summary.ilike.${pattern}`
    );
  }

  const { data: rows, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, endOffset);

  if (error) {
    return {
      logs: [],
      pagination: {
        page: filter.page,
        pageSize: filter.pageSize,
        total: 0,
        totalPages: 1,
      },
      error: "Unable to load organization audit logs.",
    };
  }

  const logRows = rows ?? [];
  const actorIds = Array.from(
    new Set(
      logRows
        .map((r) => r.actor_user_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );

  const actorMap = new Map<string, { label: string; role: string }>();
  if (actorIds.length > 0) {
    const { data: actors } = await supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("organization_id", organizationId)
      .in("id", actorIds);

    for (const actor of actors ?? []) {
      actorMap.set(actor.id, {
        label: actor.full_name?.trim() || actor.email,
        role: actor.role,
      });
    }
  }

  const total = count ?? logRows.length;
  const totalPages = Math.max(1, Math.ceil(total / filter.pageSize));

  return {
    logs: logRows.map((row) => {
      const actor = row.actor_user_id ? actorMap.get(row.actor_user_id) : null;
      const isSystem = row.actor_user_id === null;
      const meta =
        row.metadata &&
        typeof row.metadata === "object" &&
        !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : {};

      return {
        id: row.id,
        action: row.action,
        actionCategory: row.action_category,
        resourceType: row.resource_type,
        resourceId: row.resource_id,
        summary: row.summary,
        metadata: meta,
        actorLabel: isSystem
          ? "System"
          : (actor?.label ?? "Former / Organization Member"),
        actorRole: actor?.role ?? null,
        isSystemGenerated: isSystem,
        createdAt: row.created_at,
      };
    }),
    pagination: {
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      totalPages,
    },
    error: null,
  };
}
