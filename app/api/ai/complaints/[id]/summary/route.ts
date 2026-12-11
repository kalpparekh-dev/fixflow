import { NextResponse } from "next/server";
import { summarizeComplaintRecord } from "@/lib/ai/summarize-complaint";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `ai-summary:${auth.context.userId}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id: rawComplaintId } = await context.params;
  if (!isValidUuid(rawComplaintId)) {
    return NextResponse.json({ error: "Invalid complaint id" }, { status: 400 });
  }
  const complaintId = rawComplaintId.trim();
  const orgId = auth.context.profile.organization_id;
  const role = auth.context.profile.role;

  const supabase = await createClient();

  const { data: complaint, error: compErr } = await supabase
    .from("complaints")
    .select(
      "id, ticket_code, title, description, category, priority, status, department_id, location_id"
    )
    .eq("id", complaintId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (compErr) {
    return sanitizeDbErrorResponse(compErr, "Unable to load complaint");
  }
  if (!complaint) {
    return NextResponse.json(
      { error: "Complaint not found or not accessible" },
      { status: 404 }
    );
  }

  let updatesQuery = supabase
    .from("complaint_updates")
    .select("message, is_internal, created_at")
    .eq("complaint_id", complaint.id)
    .eq("organization_id", orgId)
    .order("created_at", { ascending: true })
    .limit(20);

  // Defense in depth alongside RLS: never query internal notes for reporters.
  if (role === "reporter") {
    updatesQuery = updatesQuery.eq("is_internal", false);
  }

  const [updatesRes, deptRes, locRes] = await Promise.all([
    updatesQuery,
    complaint.department_id
      ? supabase
          .from("departments")
          .select("name")
          .eq("id", complaint.department_id)
          .eq("organization_id", orgId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    complaint.location_id
      ? supabase
          .from("locations")
          .select("name, building, floor, room_code")
          .eq("id", complaint.location_id)
          .eq("organization_id", orgId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const locData = locRes.data;
  const locationLabel = locData
    ? [
        locData.building,
        locData.floor ? `Floor ${locData.floor}` : null,
        locData.room_code || locData.name,
      ]
        .filter(Boolean)
        .join(" · ") || locData.name
    : null;

  const publicTimelineMessages = (updatesRes.data ?? [])
    .filter((u) => !(role === "reporter" && u.is_internal))
    .map((u) => u.message);

  const summary = await summarizeComplaintRecord({
    ticketCode: complaint.ticket_code,
    title: complaint.title,
    description: complaint.description,
    category: complaint.category,
    priority: complaint.priority,
    status: complaint.status,
    departmentName: deptRes.data?.name ?? null,
    locationLabel,
    publicTimelineMessages,
  });

  return NextResponse.json({ summary });
}
