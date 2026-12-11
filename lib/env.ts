export function getPublicSupabaseEnv(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return { url, publishableKey };
}

export function hasServerSupabaseSecretKey(): boolean {
  if (typeof window !== "undefined") {
    throw new Error("Server secret key must never be accessed in the browser.");
  }

  return Boolean(
    process.env.SUPABASE_SECRET_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getServerSupabaseSecretKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("Server secret key must never be accessed in the browser.");
  }

  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!secretKey) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in server environment."
    );
  }

  return secretKey;
}

export function getGeminiApiKey(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("GEMINI_API_KEY must never be accessed in the browser.");
  }

  return process.env.GEMINI_API_KEY?.trim() || null;
}

export function getResendConfig(): {
  apiKey: string | null;
  fromAddress: string;
} {
  if (typeof window !== "undefined") {
    throw new Error("Resend credentials must never be accessed in the browser.");
  }

  return {
    apiKey: process.env.RESEND_API_KEY?.trim() || null,
    fromAddress:
      process.env.EMAIL_FROM_ADDRESS?.trim() ||
      "FixFlow Notifications <notifications@fixflow.app>",
  };
}

function isLoopbackOrLocalHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1"
  );
}

function validateAndNormalizeAppBaseUrl(
  rawUrl: string,
  requireHttpsNonLocal: boolean
): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }

    if (requireHttpsNonLocal) {
      if (parsed.protocol !== "https:" || isLoopbackOrLocalHostname(parsed.hostname)) {
        return null;
      }
    } else if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

export function getAppBaseUrl(): string {
  const isProduction = process.env.NODE_ENV === "production";
  const explicitConfigured =
    process.env.APP_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";

  if (explicitConfigured) {
    const normalized = validateAndNormalizeAppBaseUrl(
      explicitConfigured,
      isProduction
    );
    if (normalized) {
      return normalized;
    }
    if (isProduction) {
      throw new Error(
        "Invalid production APP_BASE_URL: must be an absolute HTTPS URL with a public non-localhost hostname."
      );
    }
    return "http://localhost:3000";
  }

  if (isProduction) {
    const vercelProdHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
    if (vercelProdHost) {
      const candidate = /^https?:\/\//i.test(vercelProdHost)
        ? vercelProdHost
        : `https://${vercelProdHost}`;
      const normalized = validateAndNormalizeAppBaseUrl(candidate, true);
      if (normalized) {
        return normalized;
      }
      throw new Error(
        "Invalid production VERCEL_PROJECT_PRODUCTION_URL: must be a valid non-localhost HTTPS hostname."
      );
    }

    throw new Error(
      "Missing production APP_BASE_URL (or NEXT_PUBLIC_APP_URL / VERCEL_PROJECT_PRODUCTION_URL)."
    );
  }

  return "http://localhost:3000";
}

export function getCronSecret(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("CRON_SECRET must never be accessed in the browser.");
  }
  return process.env.CRON_SECRET?.trim() || null;
}
