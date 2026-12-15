import QRCode from "qrcode";

export const QR_TOKEN_REGEX = /^[a-zA-Z0-9_-]{16,128}$/;

function isLocalhostOrLoopback(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1"
  );
}

function normalizeOriginCandidate(
  rawOrigin: string | undefined,
  requirePublicHttps: boolean
): string | null {
  if (!rawOrigin || !rawOrigin.trim()) {
    return null;
  }

  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    if (requirePublicHttps) {
      if (parsed.protocol !== "https:" || isLocalhostOrLoopback(parsed.hostname)) {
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

export type QrUrlResolutionResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Builds the frontend `/qr/<token>` URL encoded into FixFlow QR codes.
 * Rejects localhost/HTTP origins in production so printed posters never point to localhost.
 */
export function buildLocationQrUrl(params: {
  token: string | null | undefined;
  serverAppBaseUrl?: string | null;
  browserOrigin?: string | null;
  isProduction?: boolean;
}): QrUrlResolutionResult {
  const cleanToken = typeof params.token === "string" ? params.token.trim() : "";
  if (!QR_TOKEN_REGEX.test(cleanToken)) {
    return {
      ok: false,
      error:
        "This location does not have a valid QR token. Rotate or regenerate the token first.",
    };
  }

  const isProduction =
    params.isProduction ?? process.env.NODE_ENV === "production";

  const validatedBrowser = normalizeOriginCandidate(
    params.browserOrigin ?? undefined,
    isProduction
  );
  const validatedServer = normalizeOriginCandidate(
    params.serverAppBaseUrl ?? undefined,
    isProduction
  );

  // Prefer validated browser origin (supports custom domains and dev LAN origins),
  // falling back to validated server APP_BASE_URL. Never emit localhost in production.
  const resolvedOrigin = validatedBrowser ?? validatedServer;
  if (!resolvedOrigin) {
    if (isProduction) {
      return {
        ok: false,
        error:
          "Production HTTPS application URL is not configured. Configure a valid public HTTPS APP_BASE_URL before generating QR posters.",
      };
    }
    return {
      ok: false,
      error: "Unable to determine a valid application base URL for QR generation.",
    };
  }

  return {
    ok: true,
    url: `${resolvedOrigin}/qr/${encodeURIComponent(cleanToken)}`,
  };
}

export async function generateQrPngDataUrl(
  targetUrl: string,
  options?: { width?: number; margin?: number }
): Promise<string> {
  if (!targetUrl || (!targetUrl.startsWith("https://") && !targetUrl.startsWith("http://"))) {
    throw new Error("Invalid QR target URL.");
  }

  return await QRCode.toDataURL(targetUrl, {
    type: "image/png",
    width: options?.width ?? 640,
    margin: options?.margin ?? 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#232824",
      light: "#FFFFFF",
    },
  });
}

export function buildSafeQrFilename(
  locationName: string,
  roomCode?: string | null
): string {
  const parts = [locationName, roomCode]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return parts ? `fixflow-qr-${parts}.png` : "fixflow-location-qr.png";
}
