import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_ASSIGNMENT_DECISIONS,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["technician"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `assignment-respond:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id: assignmentId } = await context.params;
  if (!isValidUuid(assignmentId)) {
    return NextResponse.json(
      { error: "Invalid assignment id" },
      { status: 400 }
    );
  }

  const parsed = await parseJsonBody<{
    decision?: unknown;
    notes?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const decision =
    typeof parsed.data.decision === "string"
      ? parsed.data.decision.trim().toLowerCase()
      : "";
  if (!VALID_ASSIGNMENT_DECISIONS.has(decision)) {
    return NextResponse.json(
      { error: "Decision must be 'accept' or 'decline'" },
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
    "respond_to_assignment",
    {
      p_assignment_id: assignmentId.trim(),
      p_decision: decision,
      p_notes: notes,
    }
  );

  if (error || !assignment) {
    return sanitizeDbErrorResponse(error, "Unable to respond to assignment");
  }

  return NextResponse.json({ assignment });
}
