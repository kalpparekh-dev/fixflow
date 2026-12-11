import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { requireOrganizationMember } from "@/lib/auth/session";
import { processEmailOutboxBatch } from "@/lib/email/outbox-worker";
import { getCronSecret } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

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
  let targetOrgId: string | undefined;

  if (!isCron) {
    const auth = await requireOrganizationMember(["admin"]);
    if (!auth.ok) {
      return auth.response;
    }
    const rl = checkRateLimit({
      key: `outbox-process:${auth.context.userId}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }
    targetOrgId = auth.context.profile.organization_id;
  }

  const { searchParams } = new URL(request.url);
  const retryFailedNow = searchParams.get("retryFailed") === "1";

  if (retryFailedNow) {
    const adminClient = createAdminClient();
    let resetQuery = adminClient
      .from("email_outbox")
      .update({ next_attempt_at: new Date().toISOString() })
      .eq("status", "failed")
      .lt("attempts", 5);

    if (targetOrgId) {
      resetQuery = resetQuery.eq("organization_id", targetOrgId);
    }

    await resetQuery;
  }

  const summary = await processEmailOutboxBatch({
    organizationId: targetOrgId,
    limit: 25,
  });

  return NextResponse.json({ summary });
}
