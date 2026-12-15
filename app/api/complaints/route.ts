import { after, NextResponse } from "next/server";
import { classifyComplaintText } from "@/lib/ai/classify-complaint";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  isValidUuid,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_COMPLAINT_CATEGORIES,
  VALID_COMPLAINT_STATUSES,
  VALID_PRIORITIES,
  VALID_SOURCES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { resolveDepartmentForCategory } from "@/lib/complaints/department-mapper";
import { processEmailOutboxBatch } from "@/lib/email/outbox-worker";
import { QR_TOKEN_REGEX } from "@/lib/qr/qrcode";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() || null;
  const priority = searchParams.get("priority")?.trim() || null;
  const rawLimit = Number(searchParams.get("limit") ?? "25");
  const rawOffset = Number(searchParams.get("offset") ?? "0");

  if (status && !VALID_COMPLAINT_STATUSES.has(status)) {
    return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
  }
  if (priority && !VALID_PRIORITIES.has(priority)) {
    return NextResponse.json(
      { error: "Invalid priority filter" },
      { status: 400 }
    );
  }

  const limit =
    Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100
      ? rawLimit
      : 25;
  const offset =
    Number.isInteger(rawOffset) && rawOffset >= 0 && rawOffset <= 10_000
      ? rawOffset
      : 0;

  const supabase = await createClient();
  let query = supabase
    .from("complaints")
    .select(
      "id, ticket_code, title, description, category, priority, status, source, location_id, department_id, reporter_id, due_at, resolved_at, closed_at, created_at, updated_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) {
    query = query.eq("status", status);
  }
  if (priority) {
    query = query.eq("priority", priority);
  }

  const { data, count, error } = await query;
  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to fetch complaints");
  }

  return NextResponse.json({
    complaints: data ?? [],
    pagination: {
      limit,
      offset,
      total: count ?? 0,
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `complaints-create:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    title?: unknown;
    description?: unknown;
    locationId?: unknown;
    departmentId?: unknown;
    category?: unknown;
    priority?: unknown;
    source?: unknown;
    qrToken?: unknown;
  }>(request, 12_288);
  if (!parsed.ok) {
    return parsed.response;
  }

  const title =
    typeof parsed.data.title === "string" ? parsed.data.title.trim() : "";
  const description =
    typeof parsed.data.description === "string"
      ? parsed.data.description.trim()
      : "";
  const rawLocationId = parsed.data.locationId;
  const rawDepartmentId = parsed.data.departmentId;
  const rawCategory =
    typeof parsed.data.category === "string"
      ? parsed.data.category.trim().toLowerCase()
      : null;
  const rawPriority =
    typeof parsed.data.priority === "string"
      ? parsed.data.priority.trim().toLowerCase()
      : null;
  const rawSource =
    typeof parsed.data.source === "string"
      ? parsed.data.source.trim().toLowerCase()
      : "web";
  const rawQrToken = parsed.data.qrToken;
  const hasQrTokenField =
    rawQrToken !== undefined && rawQrToken !== null && rawQrToken !== "";
  const cleanQrToken = typeof rawQrToken === "string" ? rawQrToken.trim() : "";

  if (
    title.length < FIELD_LIMITS.titleMin ||
    title.length > FIELD_LIMITS.titleMax ||
    description.length < FIELD_LIMITS.descriptionMin ||
    description.length > FIELD_LIMITS.descriptionMax
  ) {
    return NextResponse.json(
      {
        error: `Title (${FIELD_LIMITS.titleMin}-${FIELD_LIMITS.titleMax} chars) and description (${FIELD_LIMITS.descriptionMin}-${FIELD_LIMITS.descriptionMax} chars) are required`,
      },
      { status: 400 }
    );
  }

  if (rawLocationId !== undefined && rawLocationId !== null && rawLocationId !== "" && !isValidUuid(rawLocationId)) {
    return NextResponse.json({ error: "Invalid locationId" }, { status: 400 });
  }
  if (rawDepartmentId !== undefined && rawDepartmentId !== null && rawDepartmentId !== "" && !isValidUuid(rawDepartmentId)) {
    return NextResponse.json({ error: "Invalid departmentId" }, { status: 400 });
  }
  if (rawCategory && !VALID_COMPLAINT_CATEGORIES.has(rawCategory)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  if (rawPriority && !VALID_PRIORITIES.has(rawPriority)) {
    return NextResponse.json({ error: "Invalid priority" }, { status: 400 });
  }
  if (!VALID_SOURCES.has(rawSource)) {
    return NextResponse.json({ error: "Invalid source" }, { status: 400 });
  }
  if (hasQrTokenField && rawSource !== "qr") {
    return NextResponse.json(
      { error: "QR token can only be used with QR complaint submissions" },
      { status: 400 }
    );
  }

  let locationId = isValidUuid(rawLocationId) ? rawLocationId.trim() : null;
  let departmentId = isValidUuid(rawDepartmentId)
    ? rawDepartmentId.trim()
    : null;
  const source = rawSource as "web" | "mobile" | "qr";

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;

  if (source === "qr") {
    if (auth.context.profile.role !== "reporter") {
      return NextResponse.json(
        { error: "Only Reporter accounts can submit complaints via QR code" },
        { status: 403 }
      );
    }

    if (!cleanQrToken || !QR_TOKEN_REGEX.test(cleanQrToken)) {
      return NextResponse.json(
        { error: "Valid QR token is required for QR complaint submissions" },
        { status: 400 }
      );
    }

    const { data: qrLoc, error: qrLocError } = await supabase
      .from("locations")
      .select("id")
      .eq("organization_id", orgId)
      .eq("qr_token", cleanQrToken)
      .eq("is_active", true)
      .maybeSingle();

    if (qrLocError) {
      return sanitizeDbErrorResponse(qrLocError, "Unable to validate QR location");
    }
    if (!qrLoc) {
      return NextResponse.json(
        {
          error:
            "This QR location is invalid, rotated, deactivated, or does not belong to your organization",
        },
        { status: 404 }
      );
    }
    if (locationId && locationId !== qrLoc.id) {
      return NextResponse.json(
        { error: "Submitted location does not match the scanned QR code" },
        { status: 400 }
      );
    }

    // Bind locationId strictly to the server-validated QR location.
    locationId = qrLoc.id;
  } else if (locationId) {
    const { data: loc, error: locError } = await supabase
      .from("locations")
      .select("id")
      .eq("id", locationId)
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .maybeSingle();

    if (locError) {
      return sanitizeDbErrorResponse(locError, "Unable to validate location");
    }
    if (!loc) {
      return NextResponse.json(
        { error: "Active location not found in organization" },
        { status: 404 }
      );
    }
  }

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

  const classification = await classifyComplaintText(title, description);
  const effectiveCategory = rawCategory || classification.category;
  const effectivePriority = rawPriority || classification.priority;

  if (!departmentId) {
    departmentId = await resolveDepartmentForCategory(
      supabase,
      orgId,
      effectiveCategory
    );
  }

  const { data: complaint, error } = await supabase
    .from("complaints")
    .insert({
      organization_id: orgId,
      reporter_id: auth.context.userId,
      location_id: locationId,
      department_id: departmentId,
      title,
      description,
      category: effectiveCategory,
      priority: effectivePriority,
      status: "open",
      source,
      ai_category: classification.category,
      ai_priority: classification.priority,
      ai_confidence: classification.confidence,
      ai_summary: classification.summary,
    })
    .select("*")
    .single();

  if (error || !complaint) {
    return sanitizeDbErrorResponse(error, "Unable to create complaint");
  }

  const { error: updateError } = await supabase
    .from("complaint_updates")
    .insert({
      organization_id: orgId,
      complaint_id: complaint.id,
      actor_id: auth.context.userId,
      update_type: "ai_triage",
      new_status: "open",
      message: `Complaint created (${effectiveCategory}, ${effectivePriority} priority).`,
      is_internal: false,
    });

  if (updateError) {
    return sanitizeDbErrorResponse(
      updateError,
      "Complaint created, but initial timeline log failed"
    );
  }

  after(async () => {
    try {
      await processEmailOutboxBatch({ organizationId: orgId, limit: 10 });
    } catch {
      // Email outbox errors must never affect complaint creation
    }
  });

  return NextResponse.json({ complaint, classification }, { status: 201 });
}
