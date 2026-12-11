import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  ALLOWED_MEDIA_MIME_TYPES,
  isValidUuid,
  MAX_ATTACHMENT_BYTES,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_ATTACHMENT_TYPES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `upload-url:${auth.context.userId}`,
    limit: 30,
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
    attachmentType?: unknown;
    mimeType?: unknown;
    sizeBytes?: unknown;
  }>(request, 2048);
  if (!parsed.ok) {
    return parsed.response;
  }

  const attachmentType =
    typeof parsed.data.attachmentType === "string"
      ? parsed.data.attachmentType.trim()
      : "";
  const mimeType =
    typeof parsed.data.mimeType === "string"
      ? parsed.data.mimeType.trim().toLowerCase()
      : "";
  const sizeBytes = parsed.data.sizeBytes;

  if (!VALID_ATTACHMENT_TYPES.has(attachmentType)) {
    return NextResponse.json(
      { error: "attachmentType must be complaint_photo or repair_evidence" },
      { status: 400 }
    );
  }

  const extension = ALLOWED_MEDIA_MIME_TYPES[mimeType];
  if (!extension) {
    return NextResponse.json(
      { error: "Unsupported image mimeType (allowed: jpeg, png, webp, heic)" },
      { status: 400 }
    );
  }

  if (
    typeof sizeBytes !== "number" ||
    !Number.isInteger(sizeBytes) ||
    sizeBytes < 1 ||
    sizeBytes > MAX_ATTACHMENT_BYTES
  ) {
    return NextResponse.json(
      { error: `sizeBytes must be between 1 and ${MAX_ATTACHMENT_BYTES} bytes` },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const orgId = auth.context.profile.organization_id;
  const role = auth.context.profile.role;

  // Verify RLS-scoped access to the target complaint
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

  if (attachmentType === "complaint_photo") {
    if (role !== "admin" && complaint.reporter_id !== auth.context.userId) {
      return NextResponse.json(
        { error: "Only the complaint reporter or admin can upload complaint photos" },
        { status: 403 }
      );
    }
  } else if (attachmentType === "repair_evidence") {
    if (role !== "admin") {
      if (role !== "technician") {
        return NextResponse.json(
          { error: "Only assigned technicians or admins can upload repair evidence" },
          { status: 403 }
        );
      }

      const { data: activeAssignment } = await supabase
        .from("assignments")
        .select("id")
        .eq("complaint_id", complaintId)
        .eq("organization_id", orgId)
        .eq("technician_id", auth.context.userId)
        .eq("is_active", true)
        .maybeSingle();

      if (!activeAssignment) {
        return NextResponse.json(
          { error: "Active assignment required to upload repair evidence" },
          { status: 403 }
        );
      }
    }

    if (role !== "admin" && complaint.status === "closed") {
      return NextResponse.json(
        { error: "Cannot upload repair evidence to a closed complaint" },
        { status: 409 }
      );
    }
  }

  const MAX_ATTACHMENTS_PER_COMPLAINT = 20;
  const { count: attachmentCount, error: countError } = await supabase
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("complaint_id", complaintId)
    .eq("organization_id", orgId);

  if (countError) {
    return sanitizeDbErrorResponse(
      countError,
      "Unable to verify attachment count"
    );
  }

  if ((attachmentCount ?? 0) >= MAX_ATTACHMENTS_PER_COMPLAINT) {
    return NextResponse.json(
      {
        error: `Maximum of ${MAX_ATTACHMENTS_PER_COMPLAINT} attachments per complaint reached`,
      },
      { status: 409 }
    );
  }

  const prefix = attachmentType === "repair_evidence" ? "repair" : "photo";
  const storagePath = `${orgId}/${complaintId}/${prefix}_${crypto.randomUUID()}.${extension}`;

  const { data: signed, error: signError } = await supabase.storage
    .from("complaint-media")
    .createSignedUploadUrl(storagePath);

  if (signError || !signed) {
    return NextResponse.json(
      { error: "Unable to create signed upload URL" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    bucket: "complaint-media",
    path: signed.path,
    token: signed.token,
    signedUrl: signed.signedUrl,
    attachmentType,
    mimeType,
  });
}
