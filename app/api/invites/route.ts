import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  isValidUuid,
  normalizeEmail,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_INVITE_ROLES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_invites")
    .select(
      "id, email, role, department_id, invited_by, expires_at, accepted_at, accepted_by, revoked_at, created_at"
    )
    .eq("organization_id", auth.context.profile.organization_id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to list invitations");
  }

  return NextResponse.json({ invites: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `invites-create:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    email?: unknown;
    role?: unknown;
    departmentId?: unknown;
    expiresInDays?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const email = normalizeEmail(parsed.data.email);
  if (!email) {
    return NextResponse.json(
      { error: "A valid email address is required" },
      { status: 400 }
    );
  }

  const role =
    typeof parsed.data.role === "string" ? parsed.data.role.trim() : "";
  if (!VALID_INVITE_ROLES.has(role)) {
    return NextResponse.json(
      { error: "Invite role must be reporter or technician" },
      { status: 400 }
    );
  }

  const rawDeptId = parsed.data.departmentId;
  if (
    rawDeptId !== undefined &&
    rawDeptId !== null &&
    rawDeptId !== "" &&
    !isValidUuid(rawDeptId)
  ) {
    return NextResponse.json({ error: "Invalid departmentId" }, { status: 400 });
  }
  const departmentId = isValidUuid(rawDeptId) ? rawDeptId.trim() : null;

  const rawDays =
    typeof parsed.data.expiresInDays === "number"
      ? parsed.data.expiresInDays
      : 7;
  if (!Number.isInteger(rawDays) || rawDays < 1 || rawDays > 30) {
    return NextResponse.json(
      { error: "expiresInDays must be an integer between 1 and 30" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  if (departmentId) {
    const { data: dept, error: deptError } = await supabase
      .from("departments")
      .select("id")
      .eq("id", departmentId)
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .maybeSingle();

    if (deptError) {
      return sanitizeDbErrorResponse(deptError, "Unable to validate department");
    }
    if (!dept) {
      return NextResponse.json(
        { error: "Active department not found in organization" },
        { status: 404 }
      );
    }
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto
    .createHash("sha256")
    .update(rawToken, "utf8")
    .digest("hex");
  const expiresAt = new Date(
    Date.now() + rawDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: invite, error } = await supabase
    .from("organization_invites")
    .insert({
      organization_id: orgId,
      email,
      role,
      department_id: departmentId,
      invited_by: auth.context.userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    .select(
      "id, email, role, department_id, expires_at, created_at"
    )
    .single();

  if (error || !invite) {
    return sanitizeDbErrorResponse(
      error,
      "Unable to create invitation (a pending invite may already exist for this email)"
    );
  }

  return NextResponse.json(
    {
      invite,
      // Returned once at creation time; only the SHA-256 hash is stored in the database.
      inviteToken: rawToken,
    },
    { status: 201 }
  );
}
