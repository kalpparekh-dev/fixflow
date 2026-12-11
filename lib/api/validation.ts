import { NextResponse } from "next/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const VALID_COMPLAINT_STATUSES = new Set([
  "open",
  "assigned",
  "in_progress",
  "awaiting_confirmation",
  "resolved",
  "closed",
  "reopened",
]);

export const VALID_PRIORITIES = new Set(["low", "medium", "high", "urgent"]);

export const VALID_COMPLAINT_CATEGORIES = new Set([
  "plumbing",
  "electrical",
  "hvac",
  "carpentry",
  "it_network",
  "housekeeping",
  "security",
  "general",
]);

export const VALID_ORG_TYPES = new Set([
  "college",
  "hostel",
  "apartment_society",
  "office",
  "other",
]);

export const VALID_SOURCES = new Set(["web", "mobile", "qr"]);

export const VALID_INVITE_ROLES = new Set(["reporter", "technician"]);

export const VALID_ASSIGNMENT_DECISIONS = new Set(["accept", "decline"]);

export const VALID_ATTACHMENT_TYPES = new Set([
  "complaint_photo",
  "repair_evidence",
]);

export const ALLOWED_MEDIA_MIME_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const FIELD_LIMITS = {
  orgNameMin: 2,
  orgNameMax: 120,
  orgSlugMin: 2,
  orgSlugMax: 80,
  deptNameMin: 2,
  deptNameMax: 80,
  deptCodeMax: 16,
  locNameMin: 1,
  locNameMax: 120,
  titleMin: 3,
  titleMax: 160,
  descriptionMin: 5,
  descriptionMax: 4000,
  notesMax: 1000,
  messageMax: 2000,
  commentMax: 1000,
  qrTokenMin: 16,
  qrTokenMax: 128,
  inviteTokenMin: 16,
  inviteTokenMax: 256,
} as const;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return null;
  }
  return normalized;
}

export async function parseJsonBody<T extends Record<string, unknown>>(
  request: Request,
  maxBytes = 16_384
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request payload too large" },
          { status: 413 }
        ),
      };
    }
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unable to read request body" },
        { status: 400 }
      ),
    };
  }

  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request payload too large" },
        { status: 413 }
      ),
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "JSON body must be an object" },
          { status: 400 }
        ),
      };
    }
    return { ok: true, data: parsed as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }),
    };
  }
}

interface DbErrorLike {
  code?: string;
  message?: string;
}

const SAFE_RPC_MESSAGES: ReadonlyArray<{
  pattern: RegExp;
  status: number;
  message: string;
}> = [
  {
    pattern: /already belongs to an organization/i,
    status: 409,
    message: "User already belongs to an organization",
  },
  {
    pattern: /organization slug/i,
    status: 409,
    message: "An organization with this slug already exists",
  },
  {
    pattern: /invitation not found/i,
    status: 404,
    message: "Invitation not found",
  },
  {
    pattern: /invitation has been revoked/i,
    status: 410,
    message: "Invitation has been revoked",
  },
  {
    pattern: /invitation has already been used/i,
    status: 409,
    message: "Invitation has already been used",
  },
  {
    pattern: /invitation has expired/i,
    status: 410,
    message: "Invitation has expired",
  },
  {
    pattern: /invitation email does not match/i,
    status: 403,
    message: "Invitation email does not match your signed-in account",
  },
  {
    pattern: /assignment not found/i,
    status: 404,
    message: "Assignment not found",
  },
  {
    pattern: /assignment is no longer pending/i,
    status: 409,
    message: "Assignment has already been responded to",
  },
  {
    pattern: /complaint not found/i,
    status: 404,
    message: "Complaint not found",
  },
  {
    pattern: /active technician not found/i,
    status: 404,
    message: "Active technician not found in organization",
  },
  {
    pattern: /already assigned to this technician/i,
    status: 409,
    message: "Complaint is already assigned to this technician",
  },
  {
    pattern: /cannot assign a technician to a resolved or closed complaint|cannot respond to an already resolved or closed complaint/i,
    status: 409,
    message: "Action is not allowed on a resolved or closed complaint",
  },
  {
    pattern: /invalid status transition/i,
    status: 409,
    message: "Invalid complaint status transition for your role",
  },
  {
    pattern: /already in status/i,
    status: 409,
    message: "Complaint is already in the requested status",
  },
  {
    pattern: /admin role required|only technicians|forbidden/i,
    status: 403,
    message: "Forbidden for current role",
  },
];

export function sanitizeDbErrorResponse(
  error: DbErrorLike | null | undefined,
  fallbackMessage = "Request could not be processed"
): NextResponse {
  const msg = error?.message ?? "";
  for (const entry of SAFE_RPC_MESSAGES) {
    if (entry.pattern.test(msg)) {
      return NextResponse.json({ error: entry.message }, { status: entry.status });
    }
  }

  switch (error?.code) {
    case "42501":
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    case "P0002":
      return NextResponse.json({ error: "Resource not found" }, { status: 404 });
    case "23505":
      return NextResponse.json(
        { error: "Resource already exists" },
        { status: 409 }
      );
    case "22023":
    case "22P02":
    case "23503":
    case "23514":
    case "P0001":
      return NextResponse.json({ error: fallbackMessage }, { status: 400 });
    default:
      return NextResponse.json({ error: fallbackMessage }, { status: 500 });
  }
}
