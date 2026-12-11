import { NextResponse, type NextRequest } from "next/server";
import {
  getAdminAnalyticsData,
  resolveAnalyticsDateFilter,
} from "@/lib/analytics/admin-analytics";
import { sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_complaint_metrics")
    .select("*")
    .eq("organization_id", auth.context.profile.organization_id)
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to load organization metrics");
  }

  const { searchParams } = request.nextUrl;
  const includeDetailed =
    searchParams.has("range") ||
    searchParams.has("granularity") ||
    searchParams.has("from") ||
    searchParams.has("to") ||
    searchParams.get("detailed") === "1";

  const metricsPayload = data ?? {
    organization_id: auth.context.profile.organization_id,
    total_complaints: 0,
    active_complaints: 0,
    resolved_complaints: 0,
    high_priority_open: 0,
    overdue_complaints: 0,
    avg_resolution_hours: null,
  };

  if (!includeDetailed) {
    return NextResponse.json({ metrics: metricsPayload });
  }

  const filter = resolveAnalyticsDateFilter({
    range: searchParams.get("range"),
    from: searchParams.get("from"),
    to: searchParams.get("to"),
    granularity: searchParams.get("granularity"),
  });

  const analytics = await getAdminAnalyticsData(filter);
  if (analytics.error) {
    return NextResponse.json({ error: analytics.error }, { status: 500 });
  }

  return NextResponse.json({
    metrics: metricsPayload,
    filter,
    analytics,
  });
}
