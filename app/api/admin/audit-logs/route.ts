import { NextResponse, type NextRequest } from "next/server";
import { isValidUtcDateString } from "@/lib/analytics/admin-analytics";
import { requireOrganizationMember } from "@/lib/auth/session";
import {
  getOrganizationAuditLogs,
  resolveAuditLogFilters,
  VALID_AUDIT_CATEGORIES,
  type AuditActionCategory,
} from "@/lib/audit/audit-logs";

export async function GET(request: NextRequest) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const searchParams = request.nextUrl.searchParams;
  const rawCategory = searchParams.get("category")?.trim().toLowerCase() ?? "";
  const rawFrom = searchParams.get("from")?.trim() ?? "";
  const rawTo = searchParams.get("to")?.trim() ?? "";
  const rawPage = searchParams.get("page");
  const rawPageSize = searchParams.get("pageSize");

  if (
    rawCategory &&
    !VALID_AUDIT_CATEGORIES.has(rawCategory as AuditActionCategory)
  ) {
    return NextResponse.json(
      { error: "Invalid audit action category filter" },
      { status: 400 }
    );
  }
  if (rawFrom && !isValidUtcDateString(rawFrom)) {
    return NextResponse.json(
      { error: "Invalid from date (expected YYYY-MM-DD)" },
      { status: 400 }
    );
  }
  if (rawTo && !isValidUtcDateString(rawTo)) {
    return NextResponse.json(
      { error: "Invalid to date (expected YYYY-MM-DD)" },
      { status: 400 }
    );
  }
  if (rawFrom && rawTo && rawFrom > rawTo) {
    return NextResponse.json(
      { error: "from date cannot be after to date" },
      { status: 400 }
    );
  }

  if (rawPage !== null) {
    const p = Number(rawPage);
    if (!Number.isInteger(p) || p < 1 || p > 10_000) {
      return NextResponse.json({ error: "Invalid page" }, { status: 400 });
    }
  }
  if (rawPageSize !== null) {
    const s = Number(rawPageSize);
    if (!Number.isInteger(s) || s < 10 || s > 50) {
      return NextResponse.json(
        { error: "pageSize must be an integer between 10 and 50" },
        { status: 400 }
      );
    }
  }

  const filter = resolveAuditLogFilters({
    q: searchParams.get("q"),
    category: rawCategory,
    from: rawFrom,
    to: rawTo,
    page: rawPage,
    pageSize: rawPageSize,
  });

  const result = await getOrganizationAuditLogs(
    auth.context.profile.organization_id,
    filter
  );

  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({
    logs: result.logs,
    pagination: result.pagination,
  });
}
