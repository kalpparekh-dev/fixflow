import { NextResponse } from "next/server";
import { detectPotentialDuplicates } from "@/lib/ai/duplicate-detection";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_COMPLAINT_CATEGORIES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `ai-duplicates:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    title?: unknown;
    description?: unknown;
    category?: unknown;
    departmentId?: unknown;
    locationId?: unknown;
  }>(request, 8192);
  if (!parsed.ok) {
    return parsed.response;
  }

  const title =
    typeof parsed.data.title === "string" ? parsed.data.title.trim() : "";
  const description =
    typeof parsed.data.description === "string"
      ? parsed.data.description.trim()
      : "";

  if (
    title.length < FIELD_LIMITS.titleMin ||
    title.length > FIELD_LIMITS.titleMax ||
    description.length < FIELD_LIMITS.descriptionMin ||
    description.length > FIELD_LIMITS.descriptionMax
  ) {
    return NextResponse.json(
      {
        error: `Title (${FIELD_LIMITS.titleMin}-${FIELD_LIMITS.titleMax} chars) and description (${FIELD_LIMITS.descriptionMin}-${FIELD_LIMITS.descriptionMax} chars) are required`,
      },
      { status: 400 }
    );
  }

  const rawCategory =
    typeof parsed.data.category === "string"
      ? parsed.data.category.trim().toLowerCase()
      : null;
  const category =
    rawCategory && VALID_COMPLAINT_CATEGORIES.has(rawCategory)
      ? rawCategory
      : null;

  const departmentId = isValidUuid(parsed.data.departmentId)
    ? parsed.data.departmentId.trim()
    : null;
  const locationId = isValidUuid(parsed.data.locationId)
    ? parsed.data.locationId.trim()
    : null;

  const orgId = auth.context.profile.organization_id;
  const cutoffIso = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const supabase = await createClient();
  // Queries strictly under caller's RLS so reporters/techs/admins only compare against authorized tickets.
  const { data: rows, error } = await supabase
    .from("complaints")
    .select(
      "id, ticket_code, title, description, category, status, department_id, location_id, created_at"
    )
    .eq("organization_id", orgId)
    .gte("created_at", cutoffIso)
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to search similar complaints");
  }

  const duplicates = await detectPotentialDuplicates({
    title,
    description,
    category,
    departmentId,
    locationId,
    candidates: (rows ?? []).map((r) => ({
      id: r.id,
      ticketCode: r.ticket_code,
      title: r.title,
      description: r.description,
      category: r.category,
      status: r.status,
      departmentId: r.department_id,
      locationId: r.location_id,
      createdAt: r.created_at,
    })),
  });

  return NextResponse.json({ duplicates });
}
