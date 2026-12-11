import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  normalizeEmail,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_ORG_TYPES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function GET() {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const supabase = await createClient();
  const { data: organization, error } = await supabase
    .from("organizations")
    .select("id, name, slug, org_type, is_active, settings, created_at, updated_at")
    .eq("id", auth.context.profile.organization_id)
    .single();

  if (error || !organization) {
    return sanitizeDbErrorResponse(error, "Unable to load organization settings");
  }

  return NextResponse.json({ organization });
}

export async function PATCH(request: Request) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `org-settings:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    name?: unknown;
    slug?: unknown;
    orgType?: unknown;
    settings?: unknown;
  }>(request, 8192);
  if (!parsed.ok) {
    return parsed.response;
  }

  const orgId = auth.context.profile.organization_id;
  const supabase = await createClient();

  const { data: existingOrg, error: existingErr } = await supabase
    .from("organizations")
    .select("id, settings")
    .eq("id", orgId)
    .single();

  if (existingErr || !existingOrg) {
    return sanitizeDbErrorResponse(existingErr, "Organization not found");
  }

  const updates: {
    name?: string;
    slug?: string;
    org_type?: string;
    settings?: Record<string, string | null>;
  } = {};

  if (parsed.data.name !== undefined) {
    const name =
      typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
    if (
      name.length < FIELD_LIMITS.orgNameMin ||
      name.length > FIELD_LIMITS.orgNameMax
    ) {
      return NextResponse.json(
        {
          error: `Organization name must be ${FIELD_LIMITS.orgNameMin}-${FIELD_LIMITS.orgNameMax} characters`,
        },
        { status: 400 }
      );
    }
    updates.name = name;
  }

  if (parsed.data.slug !== undefined) {
    const slug =
      typeof parsed.data.slug === "string"
        ? parsed.data.slug.trim().toLowerCase()
        : "";
    if (
      slug.length < FIELD_LIMITS.orgSlugMin ||
      slug.length > FIELD_LIMITS.orgSlugMax ||
      !SLUG_REGEX.test(slug)
    ) {
      return NextResponse.json(
        {
          error:
            "Organization slug must be 2-80 lowercase letters, numbers, and hyphens",
        },
        { status: 400 }
      );
    }
    updates.slug = slug;
  }

  if (parsed.data.orgType !== undefined) {
    const orgType =
      typeof parsed.data.orgType === "string"
        ? parsed.data.orgType.trim()
        : "";
    if (!VALID_ORG_TYPES.has(orgType)) {
      return NextResponse.json(
        { error: "Invalid organization type" },
        { status: 400 }
      );
    }
    updates.org_type = orgType;
  }

  if (parsed.data.settings !== undefined) {
    if (
      !parsed.data.settings ||
      typeof parsed.data.settings !== "object" ||
      Array.isArray(parsed.data.settings)
    ) {
      return NextResponse.json(
        { error: "settings must be an object" },
        { status: 400 }
      );
    }

    const inputSettings = parsed.data.settings as Record<string, unknown>;
    const currentSettings =
      existingOrg.settings &&
      typeof existingOrg.settings === "object" &&
      !Array.isArray(existingOrg.settings)
        ? { ...(existingOrg.settings as Record<string, string | null>) }
        : {};

    if (inputSettings.supportEmail !== undefined) {
      if (inputSettings.supportEmail === null || inputSettings.supportEmail === "") {
        currentSettings.supportEmail = null;
      } else {
        const normalized = normalizeEmail(inputSettings.supportEmail);
        if (!normalized) {
          return NextResponse.json(
            { error: "supportEmail must be a valid email address" },
            { status: 400 }
          );
        }
        currentSettings.supportEmail = normalized;
      }
    }

    if (inputSettings.facilityAddress !== undefined) {
      if (
        inputSettings.facilityAddress === null ||
        inputSettings.facilityAddress === ""
      ) {
        currentSettings.facilityAddress = null;
      } else if (typeof inputSettings.facilityAddress === "string") {
        const addr = inputSettings.facilityAddress.trim();
        if (addr.length > 240) {
          return NextResponse.json(
            { error: "facilityAddress must be at most 240 characters" },
            { status: 400 }
          );
        }
        currentSettings.facilityAddress = addr;
      } else {
        return NextResponse.json(
          { error: "Invalid facilityAddress" },
          { status: 400 }
        );
      }
    }

    if (inputSettings.maintenanceNotes !== undefined) {
      if (
        inputSettings.maintenanceNotes === null ||
        inputSettings.maintenanceNotes === ""
      ) {
        currentSettings.maintenanceNotes = null;
      } else if (typeof inputSettings.maintenanceNotes === "string") {
        const notes = inputSettings.maintenanceNotes.trim();
        if (notes.length > 500) {
          return NextResponse.json(
            { error: "maintenanceNotes must be at most 500 characters" },
            { status: 400 }
          );
        }
        currentSettings.maintenanceNotes = notes;
      } else {
        return NextResponse.json(
          { error: "Invalid maintenanceNotes" },
          { status: 400 }
        );
      }
    }

    updates.settings = currentSettings;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid organization fields provided for update" },
      { status: 400 }
    );
  }

  const { data: organization, error } = await supabase
    .from("organizations")
    .update(updates)
    .eq("id", orgId)
    .select("id, name, slug, org_type, is_active, settings, created_at, updated_at")
    .single();

  if (error || !organization) {
    return sanitizeDbErrorResponse(
      error,
      "Unable to update organization settings"
    );
  }

  return NextResponse.json({ organization });
}
