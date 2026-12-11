import { NextResponse } from "next/server";
import { classifyComplaintText } from "@/lib/ai/classify-complaint";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { FIELD_LIMITS, parseJsonBody } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `ai-classify:${auth.context.userId}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const parsed = await parseJsonBody<{
    title?: unknown;
    description?: unknown;
  }>(request, 8192);
  if (!parsed.ok) {
    return parsed.response;
  }

  const title =
    typeof parsed.data.title === "string" ? parsed.data.title.trim() : "";
  const description =
    typeof parsed.data.description === "string"
      ? parsed.data.description.trim()
      : "";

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

  const supabase = await createClient();
  const { data: departments } = await supabase
    .from("departments")
    .select("id, name, code")
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("is_active", true)
    .order("name", { ascending: true })
    .limit(50);

  const classification = await classifyComplaintText(
    title,
    description,
    departments ?? []
  );

  return NextResponse.json({ classification });
}
