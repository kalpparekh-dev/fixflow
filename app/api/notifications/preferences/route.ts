import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const DEFAULT_PREFS = {
  assignmentEmails: true,
  statusEmails: true,
  resolutionEmails: true,
  alertEmails: true,
};

function mapRowToPreferences(row: {
  assignment_emails: boolean;
  status_emails: boolean;
  resolution_emails: boolean;
  alert_emails: boolean;
  updated_at?: string;
} | null) {
  if (!row) {
    return {
      ...DEFAULT_PREFS,
      updatedAt: null,
    };
  }
  return {
    assignmentEmails: row.assignment_emails,
    statusEmails: row.status_emails,
    resolutionEmails: row.resolution_emails,
    alertEmails: row.alert_emails,
    updatedAt: row.updated_at ?? null,
  };
}

export async function GET() {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select(
      "assignment_emails, status_emails, resolution_emails, alert_emails, updated_at"
    )
    .eq("user_id", auth.context.userId)
    .eq("organization_id", auth.context.profile.organization_id)
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(
      error,
      "Unable to load notification preferences"
    );
  }

  return NextResponse.json({
    preferences: mapRowToPreferences(data),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `notif-prefs:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    assignmentEmails?: unknown;
    statusEmails?: unknown;
    resolutionEmails?: unknown;
    alertEmails?: unknown;
  }>(request, 2048);
  if (!parsed.ok) {
    return parsed.response;
  }

  const body = parsed.data;
  const fields: Array<[keyof typeof body, string]> = [
    ["assignmentEmails", "assignmentEmails"],
    ["statusEmails", "statusEmails"],
    ["resolutionEmails", "resolutionEmails"],
    ["alertEmails", "alertEmails"],
  ];

  for (const [key, label] of fields) {
    if (body[key] !== undefined && typeof body[key] !== "boolean") {
      return NextResponse.json(
        { error: `${label} must be a boolean` },
        { status: 400 }
      );
    }
  }

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  const { data: existing } = await supabase
    .from("notification_preferences")
    .select(
      "assignment_emails, status_emails, resolution_emails, alert_emails"
    )
    .eq("user_id", auth.context.userId)
    .eq("organization_id", orgId)
    .maybeSingle();

  const nextAssignment =
    typeof body.assignmentEmails === "boolean"
      ? body.assignmentEmails
      : (existing?.assignment_emails ?? true);
  const nextStatus =
    typeof body.statusEmails === "boolean"
      ? body.statusEmails
      : (existing?.status_emails ?? true);
  const nextResolution =
    typeof body.resolutionEmails === "boolean"
      ? body.resolutionEmails
      : (existing?.resolution_emails ?? true);
  const nextAlert =
    typeof body.alertEmails === "boolean"
      ? body.alertEmails
      : (existing?.alert_emails ?? true);

  const { data: saved, error } = await supabase
    .from("notification_preferences")
    .upsert(
      {
        user_id: auth.context.userId,
        organization_id: orgId,
        assignment_emails: nextAssignment,
        status_emails: nextStatus,
        resolution_emails: nextResolution,
        alert_emails: nextAlert,
      },
      { onConflict: "user_id" }
    )
    .select(
      "assignment_emails, status_emails, resolution_emails, alert_emails, updated_at"
    )
    .single();

  if (error || !saved) {
    return sanitizeDbErrorResponse(
      error,
      "Unable to save notification preferences"
    );
  }

  return NextResponse.json({
    preferences: mapRowToPreferences(saved),
  });
}
