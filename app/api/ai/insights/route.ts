import { NextResponse, type NextRequest } from "next/server";
import { analyzeRecurringIssues } from "@/lib/ai/recurring-intelligence";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `ai-insights:${auth.context.userId}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const rawDays = Number(request.nextUrl.searchParams.get("windowDays") ?? "30");
  const windowDays = rawDays === 90 ? 90 : 30;
  const orgId = auth.context.profile.organization_id;
  const fetchCutoff = new Date(
    Date.now() - windowDays * 2 * 24 * 60 * 60 * 1000
  ).toISOString();

  const supabase = await createClient();
  const [compRes, locRes, deptRes] = await Promise.all([
    supabase
      .from("complaints")
      .select(
        "id, category, priority, status, title, location_id, department_id, created_at"
      )
      .eq("organization_id", orgId)
      .gte("created_at", fetchCutoff)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", orgId),
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", orgId),
  ]);

  if (compRes.error) {
    return sanitizeDbErrorResponse(compRes.error, "Unable to load recurring issue insights");
  }

  const locMap = new Map(
    (locRes.data ?? []).map((l) => [
      l.id,
      [l.building, l.floor ? `Floor ${l.floor}` : null, l.room_code || l.name]
        .filter(Boolean)
        .join(" · ") || l.name,
    ])
  );
  const deptMap = new Map((deptRes.data ?? []).map((d) => [d.id, d.name]));

  const insights = await analyzeRecurringIssues(
    (compRes.data ?? []).map((r) => ({
      id: r.id,
      category: r.category,
      priority: r.priority,
      status: r.status,
      title: r.title,
      locationId: r.location_id,
      locationLabel: r.location_id ? locMap.get(r.location_id) ?? null : null,
      departmentId: r.department_id,
      departmentName: r.department_id ? deptMap.get(r.department_id) ?? null : null,
      createdAt: r.created_at,
    })),
    windowDays
  );

  return NextResponse.json({ insights });
}
