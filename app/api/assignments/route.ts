import { NextResponse } from "next/server";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireOrganizationMember(["technician", "admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const activeOnly = searchParams.get("activeOnly") === "true";
  const complaintId = searchParams.get("complaintId")?.trim() || null;

  if (complaintId && !isValidUuid(complaintId)) {
    return NextResponse.json(
      { error: "Invalid complaintId filter" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  let query = supabase
    .from("assignments")
    .select(
      "id, complaint_id, technician_id, assigned_by, status, is_active, notes, accepted_at, completed_at, created_at, updated_at"
    )
    .eq("organization_id", auth.context.profile.organization_id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (auth.context.profile.role === "technician") {
    query = query.eq("technician_id", auth.context.userId);
  }

  if (activeOnly) {
    query = query.eq("is_active", true);
  }

  if (complaintId) {
    query = query.eq("complaint_id", complaintId);
  }

  const { data, error } = await query;
  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to list assignments");
  }

  return NextResponse.json({ assignments: data ?? [] });
}
