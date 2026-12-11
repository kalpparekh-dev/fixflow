import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { getPublicSupabaseEnv } from "@/lib/env";
import type { Database } from "@/types/database";

const BEARER_TOKEN_REGEX = /^Bearer +([A-Za-z0-9\-._~+/]+=*)$/i;
const MAX_BEARER_HEADER_LENGTH = 8192;

export type RequestAuthSource =
  | { kind: "none" }
  | { kind: "bearer"; token: string }
  | { kind: "invalid" };

/**
 * Parses an HTTP Authorization header for an RFC 6750 Bearer token.
 * Rejects malformed schemes, embedded whitespace, or oversized headers (fail-closed).
 */
export function parseBearerAuthorizationHeader(
  rawHeader: string | null
): RequestAuthSource {
  if (rawHeader === null) {
    return { kind: "none" };
  }

  const trimmed = rawHeader.trim();
  if (!trimmed) {
    return { kind: "none" };
  }

  if (trimmed.length > MAX_BEARER_HEADER_LENGTH) {
    return { kind: "invalid" };
  }

  const match = BEARER_TOKEN_REGEX.exec(trimmed);
  if (!match?.[1] || match[1].length < 10) {
    return { kind: "invalid" };
  }

  return { kind: "bearer", token: match[1] };
}

/**
 * Inspects incoming request headers for a Bearer access token.
 * Safe to invoke inside Next.js Route Handlers and Server Components.
 */
export async function getRequestAuthSource(): Promise<RequestAuthSource> {
  const headerStore = await headers();
  return parseBearerAuthorizationHeader(headerStore.get("authorization"));
}

export async function createClient() {
  const { url, publishableKey } = getPublicSupabaseEnv();
  const authSource = await getRequestAuthSource();

  if (authSource.kind === "bearer") {
    return createSupabaseClient<Database>(url, publishableKey, {
      global: {
        headers: {
          Authorization: `Bearer ${authSource.token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  // Fail closed if a malformed Authorization header was explicitly provided.
  if (authSource.kind === "invalid") {
    return createSupabaseClient<Database>(url, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component; proxy.ts handles cookie refresh.
        }
      },
    },
  });
}
