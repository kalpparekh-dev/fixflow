"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import type { UserRole } from "@/lib/auth/web-auth";

interface ResolvedQrLocation {
  id: string;
  name: string;
  building: string | null;
  floor: string | null;
  room_code: string | null;
  parent_location_id: string | null;
}

interface QrScanResolverProps {
  token: string;
  organizationName: string;
  role: UserRole;
}

type ResolverState =
  | { kind: "loading" }
  | { kind: "resolved"; location: ResolvedQrLocation }
  | { kind: "error"; message: string; canRetry: boolean };

const INVALID_FORMAT_MESSAGE =
  "This QR code link is invalid or malformed. Ask your facility administrator for an updated QR code.";

export function QrScanResolver({
  token,
  organizationName,
  role,
}: QrScanResolverProps) {
  const router = useRouter();
  const cleanToken = token.trim();
  const hasUsablePathSegment = Boolean(cleanToken) && !cleanToken.includes("/");

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ResolverState>(() =>
    hasUsablePathSegment
      ? { kind: "loading" }
      : { kind: "error", message: INVALID_FORMAT_MESSAGE, canRetry: false }
  );

  useEffect(() => {
    if (!hasUsablePathSegment) {
      return;
    }

    let cancelled = false;

    async function lookupLocation() {
      try {
        const res = await fetch(
          `/api/locations/qr/${encodeURIComponent(cleanToken)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        if (cancelled) return;

        const payload = (await res.json().catch(() => ({}))) as {
          location?: ResolvedQrLocation;
          error?: string;
        };

        if (cancelled) return;

        if (res.status === 401) {
          router.replace(
            `/login?next=${encodeURIComponent(`/qr/${encodeURIComponent(cleanToken)}`)}`
          );
          return;
        }

        if (res.status === 400) {
          setState({
            kind: "error",
            message: INVALID_FORMAT_MESSAGE,
            canRetry: false,
          });
          return;
        }

        if (res.status === 404) {
          setState({
            kind: "error",
            message:
              "This QR location could not be found for your organization. The code may be rotated, deactivated, or belong to another facility.",
            canRetry: false,
          });
          return;
        }

        if (res.status === 429) {
          setState({
            kind: "error",
            message:
              payload.error ??
              "Too many QR lookup attempts. Please wait a moment and try again.",
            canRetry: true,
          });
          return;
        }

        if (!res.ok || !payload.location) {
          setState({
            kind: "error",
            message:
              payload.error ??
              "Unable to verify this QR location right now. Please try again.",
            canRetry: true,
          });
          return;
        }

        setState({ kind: "resolved", location: payload.location });
      } catch {
        if (!cancelled) {
          setState({
            kind: "error",
            message:
              "Network error while verifying this QR location. Check your connection and try again.",
            canRetry: true,
          });
        }
      }
    }

    void lookupLocation();

    return () => {
      cancelled = true;
    };
  }, [attempt, cleanToken, hasUsablePathSegment, router]);

  function handleRetry() {
    if (!hasUsablePathSegment) return;
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  if (state.kind === "loading") {
    return (
      <div
        aria-busy="true"
        className="mx-auto max-w-xl rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-4"
      >
        <div className="h-5 w-44 animate-pulse rounded-lg bg-light-grey" />
        <div className="h-4 w-72 animate-pulse rounded-lg bg-light-grey" />
        <div className="h-24 animate-pulse rounded-2xl bg-ivory" />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-5">
        <AuthAlert variant="error" message={state.message} />

        <div className="flex flex-wrap items-center gap-3">
          {state.canRetry && (
            <button
              type="button"
              onClick={handleRetry}
              className="rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Try Again
            </button>
          )}
          <Link
            href={`/dashboard/${role}`}
            className="rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const { location } = state;
  const details = [
    location.building,
    location.floor ? `Floor ${location.floor}` : null,
    location.room_code ? `Room ${location.room_code}` : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-6">
      <div className="rounded-2xl border border-sage/60 bg-pale-mint/55 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold tracking-wider text-sage-deep uppercase">
            Verified QR Location
          </p>
          <span className="rounded-full border border-sage bg-white px-3 py-0.5 text-[11px] font-medium text-charcoal">
            {organizationName}
          </span>
        </div>
        <h2 className="mt-2 text-xl font-semibold text-charcoal">
          {location.name}
        </h2>
        <p className="mt-1 text-sm text-charcoal-muted">
          {details.length > 0
            ? details.join(" · ")
            : "Active facility location"}
        </p>
      </div>

      {role === "reporter" ? (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-charcoal-muted">
            This QR code matches an active location in{" "}
            <strong className="text-charcoal">{organizationName}</strong>.
            Continue below to open the complaint form with{" "}
            <strong className="text-charcoal">{location.name}</strong>{" "}
            automatically preselected.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/dashboard/reporter/report?qr=${encodeURIComponent(cleanToken)}`}
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              Report an Issue
            </Link>
            <Link
              href="/dashboard/reporter"
              className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
            >
              Back to Portal
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <AuthAlert
            variant="info"
            message={`Location verified for ${organizationName}. Complaint submission in the web portal is restricted to Reporter accounts; your current role is ${role}.`}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/complaints"
              className="inline-flex items-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
            >
              View Organization Complaints
            </Link>
            <Link
              href={`/dashboard/${role}`}
              className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
