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

const SIGNED_DOWNLOAD_TTL_SECONDS = 300;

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
  const complaintId = rawComplaintId.trim();

  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("attachments")
    .select(
      "id, complaint_id, update_id, uploaded_by, attachment_type, storage_bucket, storage_path, mime_type, size_bytes, created_at"
    )
    .eq("complaint_id", complaintId)
    .eq("organization_id", auth.context.profile.organization_id)
    .order("created_at", { ascending: true });

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to list attachments");
  }

  const attachments = await Promise.all(
    (rows ?? []).map(async (row) => {
      const { data: signed } = await supabase.storage
        .from(row.storage_bucket)
        .createSignedUrl(row.storage_path, SIGNED_DOWNLOAD_TTL_SECONDS);

      return {
        ...row,
        signedDownloadUrl: signed?.signedUrl ?? null,
        expiresInSeconds: signed?.signedUrl ? SIGNED_DOWNLOAD_TTL_SECONDS : null,
      };
    })
  );

  return NextResponse.json({ attachments });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `attachments-register:${auth.context.userId}`,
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
    storagePath?: unknown;
    attachmentType?: unknown;
    mimeType?: unknown;
    sizeBytes?: unknown;
    updateId?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const storagePath =
    typeof parsed.data.storagePath === "string"
      ? parsed.data.storagePath.trim()
      : "";
  const attachmentType =
    typeof parsed.data.attachmentType === "string"
      ? parsed.data.attachmentType.trim()
      : "";
  const mimeType =
    typeof parsed.data.mimeType === "string"
      ? parsed.data.mimeType.trim().toLowerCase()
      : "";
  const sizeBytes = parsed.data.sizeBytes;
  const rawUpdateId = parsed.data.updateId;

  if (!VALID_ATTACHMENT_TYPES.has(attachmentType)) {
    return NextResponse.json(
      { error: "attachmentType must be complaint_photo or repair_evidence" },
      { status: 400 }
    );
  }

  if (!ALLOWED_MEDIA_MIME_TYPES[mimeType]) {
    return NextResponse.json(
      { error: "Unsupported image mimeType" },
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

  if (
    rawUpdateId !== undefined &&
    rawUpdateId !== null &&
    rawUpdateId !== "" &&
    !isValidUuid(rawUpdateId)
  ) {
    return NextResponse.json({ error: "Invalid updateId" }, { status: 400 });
  }
  const updateId = isValidUuid(rawUpdateId) ? rawUpdateId.trim() : null;

  const orgId = auth.context.profile.organization_id;
  const expectedPrefix =
    attachmentType === "repair_evidence" ? "repair_" : "photo_";
  const pathPattern = new RegExp(
    `^${orgId}/${complaintId}/${expectedPrefix}[0-9a-f-]{36}\\.(jpg|jpeg|png|webp|heic)$`,
    "i"
  );

  if (!pathPattern.test(storagePath)) {
    return NextResponse.json(
      { error: "Invalid storagePath for this complaint and attachmentType" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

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

  if (updateId) {
    const { data: updateRow } = await supabase
      .from("complaint_updates")
      .select("id")
      .eq("id", updateId)
      .eq("complaint_id", complaintId)
      .eq("organization_id", orgId)
      .maybeSingle();

    if (!updateRow) {
      return NextResponse.json(
        { error: "Referenced complaint update not found" },
        { status: 404 }
      );
    }
  }

  // Verify object exists in private storage bucket under caller's RLS before recording metadata
  const fileName = storagePath.split("/").pop() ?? "";
  const { data: listedObjects, error: listError } = await supabase.storage
    .from("complaint-media")
    .list(`${orgId}/${complaintId}`, {
      limit: 1,
      search: fileName,
    });

  if (
    listError ||
    !listedObjects ||
    !listedObjects.some((obj) => obj.name === fileName)
  ) {
    return NextResponse.json(
      { error: "Uploaded file not found in complaint storage" },
      { status: 404 }
    );
  }

  const { data: attachment, error: insertError } = await supabase
    .from("attachments")
    .insert({
      organization_id: orgId,
      complaint_id: complaintId,
      update_id: updateId,
      uploaded_by: auth.context.userId,
      attachment_type: attachmentType,
      storage_bucket: "complaint-media",
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: sizeBytes,
    })
    .select("*")
    .single();

  if (insertError || !attachment) {
    return sanitizeDbErrorResponse(insertError, "Unable to register attachment");
  }

  return NextResponse.json({ attachment }, { status: 201 });
}
