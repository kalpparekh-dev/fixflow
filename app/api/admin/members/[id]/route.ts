import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_MANAGED_ROLES = new Set(["reporter", "technician"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `member-update:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id: rawMemberId } = await context.params;
  if (!isValidUuid(rawMemberId)) {
    return NextResponse.json({ error: "Invalid member id" }, { status: 400 });
  }
  const memberId = rawMemberId.trim();

  const parsed = await parseJsonBody<{
    role?: unknown;
    departmentId?: unknown;
    isActive?: unknown;
  }>(request, 2048);
  if (!parsed.ok) {
    return parsed.response;
  }

  const orgId = auth.context.profile.organization_id;
  const supabase = await createClient();

  const { data: target, error: targetError } = await supabase
    .from("profiles")
    .select("id, organization_id, role, department_id, is_active, full_name, email, created_at")
    .eq("id", memberId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (targetError) {
    return sanitizeDbErrorResponse(targetError, "Unable to load member");
  }
  if (!target) {
    return NextResponse.json(
      { error: "Member not found in your organization" },
      { status: 404 }
    );
  }

  const updates: {
    role?: string;
    department_id?: string | null;
    is_active?: boolean;
  } = {};

  if (parsed.data.role !== undefined) {
    const requestedRole =
      typeof parsed.data.role === "string" ? parsed.data.role.trim() : "";

    if (requestedRole !== target.role) {
      if (target.role === "admin") {
        return NextResponse.json(
          {
            error:
              "Administrator roles cannot be demoted through member management.",
          },
          { status: 409 }
        );
      }

      if (!ALLOWED_MANAGED_ROLES.has(requestedRole)) {
        return NextResponse.json(
          {
            error:
              "Member role changes are restricted to reporter and technician only.",
          },
          { status: 403 }
        );
      }

      updates.role = requestedRole;
    }
  }

  if (parsed.data.isActive !== undefined) {
    if (typeof parsed.data.isActive !== "boolean") {
      return NextResponse.json(
        { error: "isActive must be a boolean" },
        { status: 400 }
      );
    }

    if (!parsed.data.isActive && memberId === auth.context.userId) {
      return NextResponse.json(
        { error: "You cannot deactivate your own administrator account." },
        { status: 409 }
      );
    }

    if (!parsed.data.isActive && target.role === "admin" && target.is_active) {
      const { count: otherAdmins } = await supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("role", "admin")
        .eq("is_active", true)
        .neq("id", memberId);

      if ((otherAdmins ?? 0) === 0) {
        return NextResponse.json(
          {
            error:
              "Cannot deactivate the last active administrator in your organization.",
          },
          { status: 409 }
        );
      }
    }

    if (parsed.data.isActive !== target.is_active) {
      updates.is_active = parsed.data.isActive;
    }
  }

  // Prevent leaving active technician assignments stranded when switching to reporter or deactivating
  const removingTechCapacity =
    target.role === "technician" &&
    (updates.role === "reporter" || updates.is_active === false);

  if (removingTechCapacity) {
    const { count: activeAssignmentCount, error: assignErr } = await supabase
      .from("assignments")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("technician_id", memberId)
      .eq("is_active", true);

    if (assignErr) {
      return sanitizeDbErrorResponse(
        assignErr,
        "Unable to verify technician active assignments"
      );
    }

    if ((activeAssignmentCount ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `This technician still has ${activeAssignmentCount} active assignment(s). Reassign those complaints before changing role or deactivating.`,
        },
        { status: 409 }
      );
    }
  }

  if (parsed.data.departmentId !== undefined) {
    if (parsed.data.departmentId === null || parsed.data.departmentId === "") {
      updates.department_id = null;
    } else if (isValidUuid(parsed.data.departmentId)) {
      const deptId = parsed.data.departmentId.trim();
      const { data: dept, error: deptError } = await supabase
        .from("departments")
        .select("id")
        .eq("id", deptId)
        .eq("organization_id", orgId)
        .eq("is_active", true)
        .maybeSingle();

      if (deptError) {
        return sanitizeDbErrorResponse(
          deptError,
          "Unable to validate department"
        );
      }
      if (!dept) {
        return NextResponse.json(
          { error: "Active department not found in your organization" },
          { status: 404 }
        );
      }
      updates.department_id = deptId;
    } else {
      return NextResponse.json(
        { error: "Invalid departmentId" },
        { status: 400 }
      );
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({
      member: {
        id: target.id,
        fullName: target.full_name?.trim() || target.email,
        email: target.email,
        role: target.role,
        departmentId: target.department_id,
        isActive: target.is_active,
        createdAt: target.created_at,
      },
    });
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", memberId)
    .eq("organization_id", orgId)
    .select(
      "id, full_name, email, role, department_id, is_active, created_at"
    )
    .single();

  if (updateError || !updated) {
    return sanitizeDbErrorResponse(updateError, "Unable to update member");
  }

  return NextResponse.json({
    member: {
      id: updated.id,
      fullName: updated.full_name?.trim() || updated.email,
      email: updated.email,
      role: updated.role,
      departmentId: updated.department_id,
      isActive: updated.is_active,
      createdAt: updated.created_at,
    },
  });
}
