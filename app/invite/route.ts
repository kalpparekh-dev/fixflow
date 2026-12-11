import { NextResponse, type NextRequest } from "next/server";
import { buildInvitationPath, extractInviteToken } from "@/lib/invites/link";

export function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const candidate = searchParams.get("invite") ?? searchParams.get("token") ?? "";
  const token = extractInviteToken(candidate);
  const target = token ? buildInvitationPath(token) : "/onboarding";
  return NextResponse.redirect(new URL(target, request.url));
}
