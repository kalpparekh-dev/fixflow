import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { FIELD_LIMITS, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const QR_TOKEN_REGEX = /^[a-zA-Z0-9_-]+$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `qr:${auth.context.userId}`,
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { token: rawToken } = await context.params;
  const token = rawToken?.trim() ?? "";

  if (
    token.length < FIELD_LIMITS.qrTokenMin ||
    token.length > FIELD_LIMITS.qrTokenMax ||
    !QR_TOKEN_REGEX.test(token)
  ) {
    return NextResponse.json({ error: "Invalid QR token" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: location, error } = await supabase
    .from("locations")
    .select("id, name, building, floor, room_code, parent_location_id")
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("qr_token", token)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to resolve QR location");
  }

  if (!location) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  return NextResponse.json({ location });
}
