import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/api/rate-limit";
import {
  FIELD_LIMITS,
  parseJsonBody,
  sanitizeDbErrorResponse,
} from "@/lib/api/validation";
import { getAuthenticatedContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await getAuthenticatedContext();
  if (!auth.ok) {
    return auth.response;
  }

  const rl = checkRateLimit({
    key: `invites-accept:${auth.context.userId}`,
    limit: 10,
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

  const parsed = await parseJsonBody<{ token?: unknown }>(request, 2048);
  if (!parsed.ok) {
    return parsed.response;
  }

  const token =
    typeof parsed.data.token === "string" ? parsed.data.token.trim() : "";

  if (
    token.length < FIELD_LIMITS.inviteTokenMin ||
    token.length > FIELD_LIMITS.inviteTokenMax
  ) {
    return NextResponse.json(
      { error: "Invalid invitation token" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: membership, error } = await supabase.rpc(
    "accept_organization_invite",
    { p_token: token }
  );

  if (error || !membership) {
    return sanitizeDbErrorResponse(error, "Unable to accept invitation");
  }

  return NextResponse.json({ membership });
}
