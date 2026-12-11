import { after, NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { processEmailOutboxBatch } from "@/lib/email/outbox-worker";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `assign:${auth.context.userId}`,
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
    technicianId?: unknown;
    notes?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const rawTechnicianId = parsed.data.technicianId;
  if (!isValidUuid(rawTechnicianId)) {
    return NextResponse.json(
      { error: "Valid technicianId is required" },
      { status: 400 }
    );
  }

  const notes =
    typeof parsed.data.notes === "string" && parsed.data.notes.trim()
      ? parsed.data.notes.trim()
      : undefined;

  if (notes && notes.length > FIELD_LIMITS.notesMax) {
    return NextResponse.json(
      { error: `Notes must be at most ${FIELD_LIMITS.notesMax} characters` },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: assignment, error } = await supabase.rpc(
    "assign_complaint_technician",
    {
      p_complaint_id: complaintId.trim(),
      p_technician_id: rawTechnicianId.trim(),
      p_notes: notes,
    }
  );

  if (error || !assignment) {
    return sanitizeDbErrorResponse(error, "Unable to assign technician");
  }

  after(async () => {
    try {
      await processEmailOutboxBatch({
        organizationId: auth.context.profile.organization_id,
        limit: 10,
      });
    } catch {
      // Email outbox errors must never fail assignment
    }
  });

  return NextResponse.json({ assignment }, { status: 201 });
}
