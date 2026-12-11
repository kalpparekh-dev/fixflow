import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const includeInactive =
    searchParams.get("includeInactive") === "true" &&
    auth.context.profile.role === "admin";

  const supabase = await createClient();
  let query = supabase
    .from("departments")
    .select("id, name, code, description, sla_hours, is_active, created_at, updated_at")
    .eq("organization_id", auth.context.profile.organization_id)
    .order("name", { ascending: true });

  if (!includeInactive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to list departments");
  }

  return NextResponse.json({ departments: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `departments-create:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    name?: unknown;
    code?: unknown;
    description?: unknown;
    slaHours?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const name =
    typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
  const code =
    typeof parsed.data.code === "string" && parsed.data.code.trim()
      ? parsed.data.code.trim().toUpperCase()
      : null;
  const description =
    typeof parsed.data.description === "string" && parsed.data.description.trim()
      ? parsed.data.description.trim()
      : null;
  const slaHours =
    typeof parsed.data.slaHours === "number" ? parsed.data.slaHours : 24;

  if (
    name.length < FIELD_LIMITS.deptNameMin ||
    name.length > FIELD_LIMITS.deptNameMax
  ) {
    return NextResponse.json(
      {
        error: `Department name must be ${FIELD_LIMITS.deptNameMin}-${FIELD_LIMITS.deptNameMax} characters`,
      },
      { status: 400 }
    );
  }

  if (code && (code.length < 2 || code.length > FIELD_LIMITS.deptCodeMax)) {
    return NextResponse.json(
      { error: `Department code must be 2-${FIELD_LIMITS.deptCodeMax} characters` },
      { status: 400 }
    );
  }

  if (description && description.length > 500) {
    return NextResponse.json(
      { error: "Description must be at most 500 characters" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(slaHours) || slaHours < 1 || slaHours > 720) {
    return NextResponse.json(
      { error: "slaHours must be an integer between 1 and 720" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .insert({
      organization_id: auth.context.profile.organization_id,
      name,
      code,
      description,
      sla_hours: slaHours,
    })
    .select("id, name, code, description, sla_hours, is_active, created_at, updated_at")
    .single();

  if (error || !data) {
    return sanitizeDbErrorResponse(error, "Unable to create department");
  }

  return NextResponse.json({ department: data }, { status: 201 });
}
