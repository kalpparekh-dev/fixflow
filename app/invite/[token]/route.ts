import { NextResponse, type NextRequest } from "next/server";
import { buildInvitationPath, extractInviteToken } from "@/lib/invites/link";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  let decoded = token ?? "";
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep original token string if malformed percent encoding
  }
  const cleanToken = extractInviteToken(decoded);
  const target = cleanToken ? buildInvitationPath(cleanToken) : "/onboarding";
  return NextResponse.redirect(new URL(target, request.url));
}
