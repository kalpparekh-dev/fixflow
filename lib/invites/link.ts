/**
 * Helpers for constructing and parsing FixFlow one-time invitation links
 * and validating safe internal redirect targets.
 *
 * Raw invitation tokens are never persisted in storage or logs; they exist
 * only in volatile URLs and in-memory component state while displayed.
 */

export function sanitizeNextPath(
  rawNext: string | null | undefined,
  fallback = "/onboarding"
): string {
  if (!rawNext) {
    return fallback;
  }
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

export function buildInvitationPath(token: string): string {
  const cleanToken = token.trim();
  return `/onboarding?invite=${encodeURIComponent(cleanToken)}`;
}

export function buildInvitationUrl(origin: string, token: string): string {
  const cleanOrigin = origin.trim().replace(/\/+$/, "");
  const path = buildInvitationPath(token);
  return cleanOrigin ? `${cleanOrigin}${path}` : path;
}

/**
 * Extracts a raw invitation token whether the user pastes the raw token itself
 * or the full FixFlow invitation URL (`/onboarding?invite=<token>` or `/invite/<token>`).
 */
export function extractInviteToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return "";
  }

  const looksLikeUrlOrPath =
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("?") ||
    /(?:^|[?&])(?:invite|token)=/i.test(trimmed);

  if (!looksLikeUrlOrPath) {
    return trimmed;
  }

  try {
    const candidate = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.startsWith("?")
        ? `https://fixflow.local/onboarding${trimmed}`
        : `https://fixflow.local${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
    const parsed = new URL(candidate);
    const paramToken =
      parsed.searchParams.get("invite") ?? parsed.searchParams.get("token");
    if (paramToken && paramToken.trim()) {
      return paramToken.trim();
    }

    const pathMatch = parsed.pathname.match(/^\/invites?\/([^/]+)\/?$/i);
    if (pathMatch?.[1]) {
      return decodeURIComponent(pathMatch[1]).trim();
    }
  } catch {
    return trimmed;
  }

  return trimmed;
}
