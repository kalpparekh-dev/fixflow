import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  parseJsonBody,
  sanitizeDbErrorResponse,
  VALID_ORG_TYPES,
} from "@/lib/api/validation";
import { getAuthenticatedContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

function normalizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(request: Request) {
  const auth = await getAuthenticatedContext();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `onboard:${auth.context.userId}`,
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  if (auth.context.profile.organization_id) {
    return NextResponse.json(
      { error: "User already belongs to an organization" },
      { status: 409 }
    );
  }

  const parsed = await parseJsonBody<{
    name?: unknown;
    slug?: unknown;
    orgType?: unknown;
  }>(request, 4096);
  if (!parsed.ok) {
    return parsed.response;
  }

  const name = typeof parsed.data.name === "string" ? parsed.data.name.trim() : "";
  const rawSlug =
    typeof parsed.data.slug === "string" && parsed.data.slug.trim()
      ? parsed.data.slug
      : name;
  const slug = normalizeSlug(rawSlug);
  const orgType =
    typeof parsed.data.orgType === "string" ? parsed.data.orgType.trim() : "other";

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

  if (
    slug.length < FIELD_LIMITS.orgSlugMin ||
    slug.length > FIELD_LIMITS.orgSlugMax
  ) {
    return NextResponse.json(
      {
        error: `Organization slug must be ${FIELD_LIMITS.orgSlugMin}-${FIELD_LIMITS.orgSlugMax} characters`,
      },
      { status: 400 }
    );
  }

  if (!VALID_ORG_TYPES.has(orgType)) {
    return NextResponse.json(
      { error: "Invalid organization type" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: organization, error } = await supabase.rpc(
    "onboard_organization",
    {
      p_name: name,
      p_slug: slug,
      p_org_type: orgType,
    }
  );

  if (error || !organization) {
    return sanitizeDbErrorResponse(error, "Unable to create organization");
  }

  return NextResponse.json({ organization }, { status: 201 });
}
