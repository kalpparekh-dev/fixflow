import { after, NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_COMPLAINT_STATUSES,
} from "@/lib/api/validation";
import { requireOrganizationMember, type UserRole } from "@/lib/auth/session";
import { processEmailOutboxBatch } from "@/lib/email/outbox-worker";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `status:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id: complaintId } = await context.params;
  if (!isValidUuid(complaintId)) {
    return NextResponse.json(
      { error: "Invalid complaint id" },
      { status: 400 }
    );
  }

  const parsed = await parseJsonBody<{
    status?: unknown;
    message?: unknown;
    isInternal?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const nextStatus =
    typeof parsed.data.status === "string" ? parsed.data.status.trim() : "";

  if (!VALID_COMPLAINT_STATUSES.has(nextStatus)) {
    return NextResponse.json(
      { error: "Invalid complaint status value" },
      { status: 400 }
    );
  }

  const message =
    typeof parsed.data.message === "string" && parsed.data.message.trim()
      ? parsed.data.message.trim()
      : undefined;

  if (message && message.length > FIELD_LIMITS.messageMax) {
    return NextResponse.json(
      { error: `Message must be at most ${FIELD_LIMITS.messageMax} characters` },
      { status: 400 }
    );
  }

  const role = auth.context.profile.role as UserRole;
  const isInternal =
    Boolean(parsed.data.isInternal) && (role === "admin" || role === "technician");

  const supabase = await createClient();
  const { data: complaint, error } = await supabase.rpc(
    "transition_complaint_status",
    {
      p_complaint_id: complaintId.trim(),
      p_next_status: nextStatus,
      p_message: message,
      p_is_internal: isInternal,
    }
  );

  if (error || !complaint) {
    return sanitizeDbErrorResponse(error, "Unable to update complaint status");
  }

  after(async () => {
    try {
      await processEmailOutboxBatch({
        organizationId: auth.context.profile.organization_id,
        limit: 10,
      });
    } catch {
      // Email outbox errors must never fail status transitions
    }
  });

  return NextResponse.json({ complaint });
}
