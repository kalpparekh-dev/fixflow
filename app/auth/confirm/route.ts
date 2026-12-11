import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function sanitizeNextPath(next: string | null): string {
  if (!next) return "/onboarding";
  const trimmed = next.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return "/onboarding";
  }
  return trimmed;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim() ?? "";
  const tokenHash = searchParams.get("token_hash")?.trim() ?? "";
  const rawType = searchParams.get("type")?.trim() ?? "";
  const otpType = ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)
    ? (rawType as EmailOtpType)
    : null;
  const safeNext = sanitizeNextPath(searchParams.get("next"));

  const redirectTo = new URL(safeNext, request.url);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(redirectTo);
    }
  }

  if (tokenHash && otpType) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });

    if (!error) {
      return NextResponse.redirect(redirectTo);
    }
  }

  const errorRedirect = request.nextUrl.clone();
  errorRedirect.search = "";
  if (otpType === "recovery" || safeNext.startsWith("/reset-password")) {
    errorRedirect.pathname = "/forgot-password";
    errorRedirect.searchParams.set("auth_error", "reset_link_invalid");
  } else {
    errorRedirect.pathname = "/login";
    errorRedirect.searchParams.set("auth_error", "verification_failed");
  }

  return NextResponse.redirect(errorRedirect);
}
