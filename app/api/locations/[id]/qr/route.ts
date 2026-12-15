import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `qr-rotate:${auth.context.userId}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid location id" }, { status: 400 });
  }

  const qrToken = crypto.randomBytes(24).toString("hex");
  const supabase = await createClient();

  const { data: location, error } = await supabase
    .from("locations")
    .update({ qr_token: qrToken })
    .eq("id", id.trim())
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("is_active", true)
    .select("id, name, building, floor, room_code, qr_token")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to generate QR token");
  }
  if (!location) {
    return NextResponse.json(
      { error: "Active location not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    location,
    qrToken: location.qr_token,
    qrPath: `/qr/${location.qr_token}`,
    lookupPath: `/api/locations/qr/${location.qr_token}`,
  });
}
