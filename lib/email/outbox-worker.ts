import { renderComplaintEmail } from "@/lib/email/templates";
import { getResendConfig, hasServerSupabaseSecretKey } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export interface OutboxProcessSummary {
  claimed: number;
  accepted: number;
  skipped: number;
  failed: number;
  providerConfigured: boolean;
}

export interface OrgOutboxHealthSummary {
  counts: {
    pending: number;
    processing: number;
    accepted: number;
    failed: number;
    skipped: number;
  };
  providerConfigured: boolean;
  adminClientConfigured: boolean;
  recentAttempts: Array<{
    id: string;
    eventType: string;
    status: string;
    attempts: number;
    lastError: string | null;
    createdAt: string;
  }>;
}

function getPreferenceColumn(category: string):
  | "assignment_emails"
  | "status_emails"
  | "resolution_emails"
  | "alert_emails" {
  switch (category) {
    case "assignment":
      return "assignment_emails";
    case "resolution":
      return "resolution_emails";
    case "alert":
      return "alert_emails";
    case "status":
    default:
      return "status_emails";
  }
}

const OUTBOX_DEFAULT_MAX_ATTEMPTS = 5;
const OUTBOX_LEASE_DURATION_MS = 120_000;
const OUTBOX_BATCH_MAX_RUNTIME_MS = 25_000;
const OUTBOX_EXHAUSTED_RETRY_AT_ISO = "9999-12-31T23:59:59.999Z";

function computeBackoffIso(nextAttemptNumber: number, baseNowMs = Date.now()): string {
  const delayMinutes = Math.min(60, Math.pow(2, Math.max(0, nextAttemptNumber - 1)));
  return new Date(baseNowMs + delayMinutes * 60_000).toISOString();
}

async function recoverStaleProcessingClaims(
  adminClient: ReturnType<typeof createAdminClient>,
  params: {
    organizationId?: string;
    staleBeforeIso: string;
    nowMs: number;
    limit: number;
  }
): Promise<number> {
  let staleQuery = adminClient
    .from("email_outbox")
    .select("id, attempts, max_attempts, updated_at")
    .eq("status", "processing")
    .lte("updated_at", params.staleBeforeIso)
    .order("updated_at", { ascending: true })
    .limit(params.limit);

  if (params.organizationId) {
    staleQuery = staleQuery.eq("organization_id", params.organizationId);
  }

  const { data: staleRows, error: staleError } = await staleQuery;
  if (staleError || !staleRows || staleRows.length === 0) {
    return 0;
  }

  let recovered = 0;
  for (const staleRow of staleRows) {
    const nextAttempts = staleRow.attempts + 1;
    const exhausted = nextAttempts >= staleRow.max_attempts;

    const { data: updatedRow, error: updateError } = await adminClient
      .from("email_outbox")
      .update({
        status: "failed",
        attempts: nextAttempts,
        last_error: exhausted
          ? "Worker lease expired after max attempts; delivery status unconfirmed."
          : "Previous worker lease expired while processing; queued for idempotent retry.",
        next_attempt_at: exhausted
          ? OUTBOX_EXHAUSTED_RETRY_AT_ISO
          : computeBackoffIso(nextAttempts, params.nowMs),
      })
      .eq("id", staleRow.id)
      .eq("status", "processing")
      .eq("updated_at", staleRow.updated_at)
      .select("id")
      .maybeSingle();

    if (!updateError && updatedRow) {
      recovered += 1;
    }
  }

  return recovered;
}

export async function processEmailOutboxBatch(options?: {
  organizationId?: string;
  limit?: number;
  nowMs?: number;
  leaseDurationMs?: number;
  maxRuntimeMs?: number;
}): Promise<OutboxProcessSummary> {
  if (typeof window !== "undefined") {
    throw new Error("Email outbox worker must run on the server.");
  }

  const limit = Math.min(Math.max(options?.limit ?? 15, 1), 25);
  const nowMs = options?.nowMs ?? Date.now();
  const leaseDurationMs = Math.max(
    options?.leaseDurationMs ?? OUTBOX_LEASE_DURATION_MS,
    10_000
  );
  const maxRuntimeMs = Math.max(
    options?.maxRuntimeMs ?? OUTBOX_BATCH_MAX_RUNTIME_MS,
    1_000
  );
  const batchStartMs = Date.now();
  const { apiKey, fromAddress } = getResendConfig();
  const adminClient = createAdminClient();
  const nowIso = new Date(nowMs).toISOString();
  const staleBeforeIso = new Date(nowMs - leaseDurationMs).toISOString();

  await recoverStaleProcessingClaims(adminClient, {
    organizationId: options?.organizationId,
    staleBeforeIso,
    nowMs,
    limit,
  });

  // Query pending and retry-eligible failed rows separately with attempts < default max
  // applied in the database query before LIMIT so exhausted jobs never starve new emails.
  let pendingQuery = adminClient
    .from("email_outbox")
    .select("*")
    .eq("status", "pending")
    .lte("next_attempt_at", nowIso)
    .lt("attempts", OUTBOX_DEFAULT_MAX_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(limit);

  let failedQuery = adminClient
    .from("email_outbox")
    .select("*")
    .eq("status", "failed")
    .lte("next_attempt_at", nowIso)
    .lt("attempts", OUTBOX_DEFAULT_MAX_ATTEMPTS)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (options?.organizationId) {
    pendingQuery = pendingQuery.eq("organization_id", options.organizationId);
    failedQuery = failedQuery.eq("organization_id", options.organizationId);
  }

  const [pendingRes, failedRes] = await Promise.all([pendingQuery, failedQuery]);
  if (pendingRes.error && failedRes.error) {
    return {
      claimed: 0,
      accepted: 0,
      skipped: 0,
      failed: 0,
      providerConfigured: Boolean(apiKey),
    };
  }

  const combinedRows = [
    ...(pendingRes.data ?? []),
    ...(failedRes.data ?? []),
  ];

  // Filter any row with custom max_attempts < OUTBOX_DEFAULT_MAX_ATTEMPTS and quarantine
  // it out of the active retry window so it cannot occupy future batch queries.
  const seenCandidateIds = new Set<string>();
  const eligibleCandidates = [];
  for (const row of combinedRows) {
    if (seenCandidateIds.has(row.id)) continue;
    seenCandidateIds.add(row.id);

    if (row.attempts >= row.max_attempts) {
      if (row.status === "failed") {
        await adminClient
          .from("email_outbox")
          .update({ next_attempt_at: OUTBOX_EXHAUSTED_RETRY_AT_ISO })
          .eq("id", row.id)
          .eq("status", "failed")
          .eq("attempts", row.attempts);
      }
      continue;
    }

    eligibleCandidates.push(row);
  }

  eligibleCandidates.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const candidates = eligibleCandidates.slice(0, limit);

  if (candidates.length === 0) {
    return {
      claimed: 0,
      accepted: 0,
      skipped: 0,
      failed: 0,
      providerConfigured: Boolean(apiKey),
    };
  }

  let claimed = 0;
  let accepted = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of candidates) {
    if (Date.now() - batchStartMs >= maxRuntimeMs) {
      break;
    }

    const leaseUntilIso = new Date(nowMs + leaseDurationMs).toISOString();

    // Atomic compare-and-set claim with lease expiry to prevent concurrent double-delivery
    const { data: lockedRow, error: lockError } = await adminClient
      .from("email_outbox")
      .update({
        status: "processing",
        next_attempt_at: leaseUntilIso,
      })
      .eq("id", row.id)
      .eq("status", row.status)
      .eq("attempts", row.attempts)
      .eq("updated_at", row.updated_at)
      .select("*")
      .maybeSingle();

    if (lockError || !lockedRow) {
      continue;
    }
    claimed += 1;

    // Re-check recipient active status and current notification preferences before sending
    if (lockedRow.recipient_id) {
      const [{ data: profile }, { data: prefs }] = await Promise.all([
        adminClient
          .from("profiles")
          .select("id, is_active, email")
          .eq("id", lockedRow.recipient_id)
          .eq("organization_id", lockedRow.organization_id)
          .maybeSingle(),
        adminClient
          .from("notification_preferences")
          .select(
            "assignment_emails, status_emails, resolution_emails, alert_emails"
          )
          .eq("user_id", lockedRow.recipient_id)
          .eq("organization_id", lockedRow.organization_id)
          .maybeSingle(),
      ]);

      if (!profile || !profile.is_active || !profile.email?.trim()) {
        await adminClient
          .from("email_outbox")
          .update({
            status: "skipped",
            last_error: "Recipient inactive or missing email.",
          })
          .eq("id", lockedRow.id);
        skipped += 1;
        continue;
      }

      if (prefs) {
        const prefCol = getPreferenceColumn(lockedRow.preference_category);
        if (!prefs[prefCol]) {
          await adminClient
            .from("email_outbox")
            .update({
              status: "skipped",
              last_error: "Skipped by user notification preferences.",
            })
            .eq("id", lockedRow.id);
          skipped += 1;
          continue;
        }
      }
    }

    const nextAttempts = lockedRow.attempts + 1;
    const exhausted = nextAttempts >= lockedRow.max_attempts;
    const failureNextAttemptIso = exhausted
      ? OUTBOX_EXHAUSTED_RETRY_AT_ISO
      : computeBackoffIso(nextAttempts, nowMs);

    if (!apiKey) {
      await adminClient
        .from("email_outbox")
        .update({
          status: "failed",
          attempts: nextAttempts,
          last_error: "RESEND_API_KEY is not configured in server environment.",
          next_attempt_at: failureNextAttemptIso,
        })
        .eq("id", lockedRow.id);
      failed += 1;
      continue;
    }

    const rendered = renderComplaintEmail(
      lockedRow.event_type,
      lockedRow.subject,
      lockedRow.payload
    );

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": lockedRow.idempotency_key,
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [lockedRow.recipient_email],
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });

      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        name?: string;
      };

      if (!response.ok || !body.id) {
        const errMsg =
          body.message ||
          body.name ||
          `Resend returned HTTP ${response.status}`;
        await adminClient
          .from("email_outbox")
          .update({
            status: "failed",
            attempts: nextAttempts,
            last_error: errMsg.slice(0, 500),
            next_attempt_at: failureNextAttemptIso,
          })
          .eq("id", lockedRow.id);
        failed += 1;
        continue;
      }

      await adminClient
        .from("email_outbox")
        .update({
          status: "accepted",
          provider_message_id: body.id,
          accepted_at: new Date().toISOString(),
          attempts: nextAttempts,
          last_error: null,
        })
        .eq("id", lockedRow.id);
      accepted += 1;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Email provider request failed";
      await adminClient
        .from("email_outbox")
        .update({
          status: "failed",
          attempts: nextAttempts,
          last_error: msg.slice(0, 500),
          next_attempt_at: failureNextAttemptIso,
        })
        .eq("id", lockedRow.id);
      failed += 1;
    }
  }

  return {
    claimed,
    accepted,
    skipped,
    failed,
    providerConfigured: Boolean(apiKey),
  };
}

export async function getOrgOutboxHealthSummary(
  organizationId: string
): Promise<OrgOutboxHealthSummary> {
  const { apiKey } = getResendConfig();

  // email_outbox restricts direct client access via RLS; when the server secret key
  // is not configured, degrade gracefully so user email preferences still load.
  if (!hasServerSupabaseSecretKey()) {
    return {
      counts: {
        pending: 0,
        processing: 0,
        accepted: 0,
        failed: 0,
        skipped: 0,
      },
      providerConfigured: Boolean(apiKey),
      adminClientConfigured: false,
      recentAttempts: [],
    };
  }

  const adminClient = createAdminClient();

  const statuses = ["pending", "processing", "accepted", "failed", "skipped"] as const;
  const countQueries = statuses.map((st) =>
    adminClient
      .from("email_outbox")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("status", st)
  );

  const recentQuery = adminClient
    .from("email_outbox")
    .select("id, event_type, status, attempts, last_error, created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(10);

  const results = await Promise.all([...countQueries, recentQuery]);
  const counts = {
    pending: results[0].count ?? 0,
    processing: results[1].count ?? 0,
    accepted: results[2].count ?? 0,
    failed: results[3].count ?? 0,
    skipped: results[4].count ?? 0,
  };

  const recentRows =
    (results[5].data as
      | Array<{
          id: string;
          event_type: string;
          status: string;
          attempts: number;
          last_error: string | null;
          created_at: string;
        }>
      | null) ?? [];

  return {
    counts,
    providerConfigured: Boolean(apiKey),
    adminClientConfigured: true,
    recentAttempts: recentRows.map((row) => ({
      id: row.id,
      eventType: row.event_type,
      status: row.status,
      attempts: row.attempts,
      lastError: row.last_error,
      createdAt: row.created_at,
    })),
  };
}
