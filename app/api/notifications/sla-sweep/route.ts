import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { processEmailOutboxBatch } from "@/lib/email/outbox-worker";
import { getCronSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

function hasValidCronSecret(request: Request): boolean {
  const configured = getCronSecret();
  if (!configured) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return false;

  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(configured, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const isCron = hasValidCronSecret(request);

  if (isCron) {
    const adminClient = createAdminClient();
    const { data: alertsCreated, error } = await adminClient.rpc(
      "dispatch_overdue_complaint_alerts"
    );
    if (error) {
      return sanitizeDbErrorResponse(error, "Unable to run overdue SLA sweep");
    }

    const outboxSummary = await processEmailOutboxBatch({ limit: 30 });
    return NextResponse.json({
      alertsCreated: alertsCreated ?? 0,
      outboxSummary,
    });
  }

  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `sla-sweep:${auth.context.userId}`,
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const orgId = auth.context.profile.organization_id;
  const supabase = await createClient();
  const { data: alertsCreated, error } = await supabase.rpc(
    "dispatch_overdue_complaint_alerts",
    { p_organization_id: orgId }
  );

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to run overdue SLA sweep");
  }

  const outboxSummary = await processEmailOutboxBatch({
    organizationId: orgId,
    limit: 25,
  });

  return NextResponse.json({
    alertsCreated: alertsCreated ?? 0,
    outboxSummary,
  });
}
