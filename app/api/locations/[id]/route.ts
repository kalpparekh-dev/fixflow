import { NextResponse } from "next/server";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid location id" }, { status: 400 });
  }
  const locationId = id.trim();

  const parsed = await parseJsonBody<{
    name?: unknown;
    building?: unknown;
    floor?: unknown;
    roomCode?: unknown;
    parentLocationId?: unknown;
    isActive?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const updates: {
    name?: string;
    building?: string | null;
    floor?: string | null;
    room_code?: string | null;
    parent_location_id?: string | null;
    is_active?: boolean;
  } = {};

  if (parsed.data.name !== undefined) {
    const name = typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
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
    updates.name = name;
  }

  if (parsed.data.building !== undefined) {
    updates.building =
      typeof parsed.data.building === "string" && parsed.data.building.trim()
        ? parsed.data.building.trim().slice(0, 80)
        : null;
  }

  if (parsed.data.floor !== undefined) {
    updates.floor =
      typeof parsed.data.floor === "string" && parsed.data.floor.trim()
        ? parsed.data.floor.trim().slice(0, 40)
        : null;
  }

  if (parsed.data.roomCode !== undefined) {
    updates.room_code =
      typeof parsed.data.roomCode === "string" && parsed.data.roomCode.trim()
        ? parsed.data.roomCode.trim().slice(0, 40)
        : null;
  }

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  if (parsed.data.parentLocationId !== undefined) {
    if (parsed.data.parentLocationId === null || parsed.data.parentLocationId === "") {
      updates.parent_location_id = null;
    } else if (isValidUuid(parsed.data.parentLocationId)) {
      const parentId = parsed.data.parentLocationId.trim();
      if (parentId === locationId) {
        return NextResponse.json(
          { error: "Location cannot be its own parent" },
          { status: 400 }
        );
      }

      const { data: parent, error: parentError } = await supabase
        .from("locations")
        .select("id")
        .eq("id", parentId)
        .eq("organization_id", orgId)
        .maybeSingle();

      if (parentError) {
        return sanitizeDbErrorResponse(parentError, "Unable to validate parent location");
      }
      if (!parent) {
        return NextResponse.json(
          { error: "Parent location not found in organization" },
          { status: 404 }
        );
      }
      updates.parent_location_id = parentId;
    } else {
      return NextResponse.json(
        { error: "Invalid parentLocationId" },
        { status: 400 }
      );
    }
  }

  if (parsed.data.isActive !== undefined) {
    if (typeof parsed.data.isActive !== "boolean") {
      return NextResponse.json({ error: "isActive must be boolean" }, { status: 400 });
    }
    updates.is_active = parsed.data.isActive;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields provided for update" },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("locations")
    .update(updates)
    .eq("id", locationId)
    .eq("organization_id", orgId)
    .select(
      "id, parent_location_id, name, building, floor, room_code, qr_token, is_active, created_at, updated_at"
    )
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to update location");
  }
  if (!data) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  return NextResponse.json({ location: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid location id" }, { status: 400 });
  }

  const locationId = id.trim();
  const orgId = auth.context.profile.organization_id;
  const supabase = await createClient();

  const [complaintsRef, childLocationsRef] = await Promise.all([
    supabase
      .from("complaints")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("location_id", locationId),
    supabase
      .from("locations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("parent_location_id", locationId),
  ]);

  if (complaintsRef.error || childLocationsRef.error) {
    return sanitizeDbErrorResponse(
      complaintsRef.error ?? childLocationsRef.error,
      "Unable to verify location references"
    );
  }

  if ((complaintsRef.count ?? 0) > 0 || (childLocationsRef.count ?? 0) > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot delete a location referenced by existing complaints or sub-locations. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("locations")
    .delete()
    .eq("id", locationId)
    .eq("organization_id", orgId)
    .select("id")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to delete location");
  }
  if (!data) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: data.id });
}
