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
    return NextResponse.json({ error: "Invalid department id" }, { status: 400 });
  }

  const parsed = await parseJsonBody<{
    name?: unknown;
    code?: unknown;
    description?: unknown;
    slaHours?: unknown;
    isActive?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const updates: {
    name?: string;
    code?: string | null;
    description?: string | null;
    sla_hours?: number;
    is_active?: boolean;
  } = {};

  if (parsed.data.name !== undefined) {
    const name = typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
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
    updates.name = name;
  }

  if (parsed.data.code !== undefined) {
    if (parsed.data.code === null || parsed.data.code === "") {
      updates.code = null;
    } else if (typeof parsed.data.code === "string") {
      const code = parsed.data.code.trim().toUpperCase();
      if (code.length < 2 || code.length > FIELD_LIMITS.deptCodeMax) {
        return NextResponse.json(
          { error: `Department code must be 2-${FIELD_LIMITS.deptCodeMax} characters` },
          { status: 400 }
        );
      }
      updates.code = code;
    } else {
      return NextResponse.json({ error: "Invalid code" }, { status: 400 });
    }
  }

  if (parsed.data.description !== undefined) {
    if (parsed.data.description === null || parsed.data.description === "") {
      updates.description = null;
    } else if (typeof parsed.data.description === "string") {
      const desc = parsed.data.description.trim();
      if (desc.length > 500) {
        return NextResponse.json(
          { error: "Description must be at most 500 characters" },
          { status: 400 }
        );
      }
      updates.description = desc;
    } else {
      return NextResponse.json({ error: "Invalid description" }, { status: 400 });
    }
  }

  if (parsed.data.slaHours !== undefined) {
    if (
      typeof parsed.data.slaHours !== "number" ||
      !Number.isInteger(parsed.data.slaHours) ||
      parsed.data.slaHours < 1 ||
      parsed.data.slaHours > 720
    ) {
      return NextResponse.json(
        { error: "slaHours must be an integer between 1 and 720" },
        { status: 400 }
      );
    }
    updates.sla_hours = parsed.data.slaHours;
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

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("departments")
    .update(updates)
    .eq("id", id.trim())
    .eq("organization_id", auth.context.profile.organization_id)
    .select("id, name, code, description, sla_hours, is_active, created_at, updated_at")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to update department");
  }
  if (!data) {
    return NextResponse.json({ error: "Department not found" }, { status: 404 });
  }

  return NextResponse.json({ department: data });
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
    return NextResponse.json({ error: "Invalid department id" }, { status: 400 });
  }

  const departmentId = id.trim();
  const orgId = auth.context.profile.organization_id;
  const supabase = await createClient();

  const [complaintsRef, membersRef, invitesRef] = await Promise.all([
    supabase
      .from("complaints")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("department_id", departmentId),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("department_id", departmentId),
    supabase
      .from("organization_invites")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("department_id", departmentId)
      .is("accepted_at", null)
      .is("revoked_at", null),
  ]);

  if (complaintsRef.error || membersRef.error || invitesRef.error) {
    return sanitizeDbErrorResponse(
      complaintsRef.error ?? membersRef.error ?? invitesRef.error,
      "Unable to verify department references"
    );
  }

  if (
    (complaintsRef.count ?? 0) > 0 ||
    (membersRef.count ?? 0) > 0 ||
    (invitesRef.count ?? 0) > 0
  ) {
    return NextResponse.json(
      {
        error:
          "Cannot delete a department referenced by existing complaints, members, or pending invitations. Deactivate it instead.",
      },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("departments")
    .delete()
    .eq("id", departmentId)
    .eq("organization_id", orgId)
    .select("id")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to delete department");
  }
  if (!data) {
    return NextResponse.json({ error: "Department not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: data.id });
}
