import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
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

  const isAdmin = auth.context.profile.role === "admin";
  const { searchParams } = new URL(request.url);
  const includeInactive =
    searchParams.get("includeInactive") === "true" && isAdmin;

  const supabase = await createClient();
  // Non-admins do not receive raw qr_token values to prevent token enumeration.
  const columns = isAdmin
    ? "id, parent_location_id, name, building, floor, room_code, qr_token, is_active, created_at, updated_at"
    : "id, parent_location_id, name, building, floor, room_code, is_active, created_at, updated_at";

  let query = supabase
    .from("locations")
    .select(columns)
    .eq("organization_id", auth.context.profile.organization_id)
    .order("name", { ascending: true });

  if (!includeInactive) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to list locations");
  }

  return NextResponse.json({ locations: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `locations-create:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    name?: unknown;
    building?: unknown;
    floor?: unknown;
    roomCode?: unknown;
    parentLocationId?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const name =
    typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
  const building =
    typeof parsed.data.building === "string" && parsed.data.building.trim()
      ? parsed.data.building.trim().slice(0, 80)
      : null;
  const floor =
    typeof parsed.data.floor === "string" && parsed.data.floor.trim()
      ? parsed.data.floor.trim().slice(0, 40)
      : null;
  const roomCode =
    typeof parsed.data.roomCode === "string" && parsed.data.roomCode.trim()
      ? parsed.data.roomCode.trim().slice(0, 40)
      : null;
  const rawParentId = parsed.data.parentLocationId;

  if (
    name.length < FIELD_LIMITS.locNameMin ||
    name.length > FIELD_LIMITS.locNameMax
  ) {
    return NextResponse.json(
      {
        error: `Location name must be ${FIELD_LIMITS.locNameMin}-${FIELD_LIMITS.locNameMax} characters`,
      },
      { status: 400 }
    );
  }

  if (
    rawParentId !== undefined &&
    rawParentId !== null &&
    rawParentId !== "" &&
    !isValidUuid(rawParentId)
  ) {
    return NextResponse.json(
      { error: "Invalid parentLocationId" },
      { status: 400 }
    );
  }
  const parentLocationId = isValidUuid(rawParentId) ? rawParentId.trim() : null;

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  if (parentLocationId) {
    const { data: parent, error: parentError } = await supabase
      .from("locations")
      .select("id")
      .eq("id", parentLocationId)
      .eq("organization_id", orgId)
      .maybeSingle();

    if (parentError) {
      return sanitizeDbErrorResponse(
        parentError,
        "Unable to validate parent location"
      );
    }
    if (!parent) {
      return NextResponse.json(
        { error: "Parent location not found in organization" },
        { status: 404 }
      );
    }
  }

  const qrToken = crypto.randomBytes(24).toString("hex");

  const { data, error } = await supabase
    .from("locations")
    .insert({
      organization_id: orgId,
      parent_location_id: parentLocationId,
      name,
      building,
      floor,
      room_code: roomCode,
      qr_token: qrToken,
    })
    .select(
      "id, parent_location_id, name, building, floor, room_code, qr_token, is_active, created_at, updated_at"
    )
    .single();

  if (error || !data) {
    return sanitizeDbErrorResponse(error, "Unable to create location");
  }

  return NextResponse.json({ location: data }, { status: 201 });
}
