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

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const { id: rawComplaintId } = await context.params;
  if (!isValidUuid(rawComplaintId)) {
    return NextResponse.json(
      { error: "Invalid complaint id" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("feedback")
    .select(
      "id, complaint_id, reporter_id, rating, resolved_confirmed, comment, created_at"
    )
    .eq("complaint_id", rawComplaintId.trim())
    .eq("organization_id", auth.context.profile.organization_id)
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to load feedback");
  }
  if (!data) {
    return NextResponse.json({ error: "Feedback not found" }, { status: 404 });
  }

  return NextResponse.json({ feedback: data });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["reporter"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `feedback:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id: rawComplaintId } = await context.params;
  if (!isValidUuid(rawComplaintId)) {
    return NextResponse.json(
      { error: "Invalid complaint id" },
      { status: 400 }
    );
  }
  const complaintId = rawComplaintId.trim();

  const parsed = await parseJsonBody<{
    rating?: unknown;
    resolvedConfirmed?: unknown;
    comment?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const rating = parsed.data.rating;
  const resolvedConfirmed = parsed.data.resolvedConfirmed;
  const comment =
    typeof parsed.data.comment === "string" && parsed.data.comment.trim()
      ? parsed.data.comment.trim()
      : null;

  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    return NextResponse.json(
      { error: "rating must be an integer between 1 and 5" },
      { status: 400 }
    );
  }

  if (typeof resolvedConfirmed !== "boolean") {
    return NextResponse.json(
      { error: "resolvedConfirmed must be a boolean" },
      { status: 400 }
    );
  }

  if (comment && comment.length > FIELD_LIMITS.commentMax) {
    return NextResponse.json(
      { error: `comment must be at most ${FIELD_LIMITS.commentMax} characters` },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  const { data: complaint, error: complaintError } = await supabase
    .from("complaints")
    .select("id, reporter_id, status")
    .eq("id", complaintId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (complaintError) {
    return sanitizeDbErrorResponse(complaintError, "Unable to verify complaint");
  }
  if (!complaint) {
    return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
  }
  if (complaint.reporter_id !== auth.context.userId) {
    return NextResponse.json(
      { error: "Only the complaint reporter can submit feedback" },
      { status: 403 }
    );
  }
  if (!["awaiting_confirmation", "resolved", "closed"].includes(complaint.status)) {
    return NextResponse.json(
      { error: "Feedback can only be submitted after resolution" },
      { status: 409 }
    );
  }

  const { data: feedback, error: insertError } = await supabase
    .from("feedback")
    .insert({
      organization_id: orgId,
      complaint_id: complaintId,
      reporter_id: auth.context.userId,
      rating,
      resolved_confirmed: resolvedConfirmed,
      comment,
    })
    .select(
      "id, complaint_id, reporter_id, rating, resolved_confirmed, comment, created_at"
    )
    .single();

  if (insertError || !feedback) {
    return sanitizeDbErrorResponse(
      insertError,
      "Unable to submit feedback (feedback may already exist for this complaint)"
    );
  }

  if (
    resolvedConfirmed &&
    (complaint.status === "awaiting_confirmation" || complaint.status === "resolved")
  ) {
    await supabase.rpc("transition_complaint_status", {
      p_complaint_id: complaintId,
      p_next_status: "closed",
      p_message: comment ?? "Reporter confirmed resolution via feedback.",
      p_is_internal: false,
    });
  } else if (
    !resolvedConfirmed &&
    (complaint.status === "awaiting_confirmation" || complaint.status === "resolved")
  ) {
    await supabase.rpc("transition_complaint_status", {
      p_complaint_id: complaintId,
      p_next_status: "reopened",
      p_message: comment ?? "Reporter reported issue unresolved via feedback.",
      p_is_internal: false,
    });
  }

  after(async () => {
    try {
      await processEmailOutboxBatch({ organizationId: orgId, limit: 10 });
    } catch {
      // Email outbox errors must never fail feedback submission
    }
  });

  return NextResponse.json({ feedback }, { status: 201 });
}
