"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import type { AuthenticatedWebSession } from "@/lib/auth/web-auth";
import { extractInviteToken } from "@/lib/invites/link";

const ORG_TYPE_OPTIONS = [
  { value: "college", label: "College / University" },
  { value: "hostel", label: "Student Hostel" },
  { value: "apartment_society", label: "Apartment Society" },
  { value: "office", label: "Office / Workplace" },
  { value: "other", label: "Other Facility" },
] as const;

const ORG_TYPE_LABELS: Record<string, string> = {
  college: "College / University",
  hostel: "Student Hostel",
  apartment_society: "Apartment Society",
  office: "Office / Workplace",
  other: "Other Facility",
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Organization Admin",
  technician: "Maintenance Technician",
  reporter: "Reporter",
};

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

interface OnboardingWorkspaceProps {
  session: AuthenticatedWebSession;
}

export function OnboardingWorkspace({ session }: OnboardingWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawInviteParam = searchParams.get("invite") ?? "";
  const initialInviteToken = extractInviteToken(rawInviteParam);

  const [activeTab, setActiveTab] = useState<"create" | "join">(
    initialInviteToken ? "join" : "create"
  );

  // Create organization form state
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [orgType, setOrgType] = useState<string>("college");
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Join invitation form state
  const [inviteToken, setInviteToken] = useState(initialInviteToken);
  const [prevInviteParam, setPrevInviteParam] = useState(rawInviteParam);
  const [joinLoading, setJoinLoading] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  if (rawInviteParam !== prevInviteParam) {
    setPrevInviteParam(rawInviteParam);
    const nextToken = extractInviteToken(rawInviteParam);
    if (nextToken) {
      setInviteToken(nextToken);
      setActiveTab("join");
    }
  }

  // User already belongs to an organization (server-verified from Supabase)
  if (session.profile.organizationId && session.organization) {
    return (
      <div className="space-y-6">
        {initialInviteToken && (
          <AuthAlert
            variant="info"
            message={`You opened an invitation link, but your signed-in account (${session.email}) already belongs to ${session.organization.name}. Sign out and sign in with the invited email address to accept this invitation.`}
          />
        )}
        <div className="rounded-2xl border border-sage/60 bg-pale-mint/65 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-sage-deep uppercase">
                Active Organization
              </p>
              <h2 className="mt-1 text-xl font-semibold text-charcoal">
                {session.organization.name}
              </h2>
            </div>
            <span className="rounded-full border border-sage bg-white px-3.5 py-1 text-xs font-semibold text-charcoal">
              {ROLE_LABELS[session.profile.role] ?? session.profile.role}
            </span>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-sage/30 pt-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-charcoal-subtle">Facility type</dt>
              <dd className="mt-0.5 font-medium text-charcoal">
                {ORG_TYPE_LABELS[session.organization.org_type] ??
                  session.organization.org_type}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Organization slug</dt>
              <dd className="mt-0.5 font-mono text-xs text-charcoal">
                {session.organization.slug}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Signed-in account</dt>
              <dd className="mt-0.5 font-medium text-charcoal">
                {session.profile.fullName || session.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Email</dt>
              <dd className="mt-0.5 text-charcoal-muted">{session.email}</dd>
            </div>
            {session.departmentName && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-charcoal-subtle">Department</dt>
                <dd className="mt-0.5 font-medium text-charcoal">
                  {session.departmentName}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <AuthAlert
          variant="info"
          message="Your account and organization membership are verified. Open your role-based dashboard to view your workspace overview."
        />

        <div className="flex flex-col items-stretch justify-between gap-3 border-t border-light-grey pt-5 sm:flex-row sm:items-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-full bg-charcoal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
          >
            Go to dashboard
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="w-full rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream sm:w-auto"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    );
  }

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setActionSuccess(null);

    const cleanName = orgName.trim();
    const cleanSlug = toSlug(orgSlug || cleanName);

    if (cleanName.length < 2 || cleanName.length > 120) {
      setCreateError("Organization name must be between 2 and 120 characters.");
      return;
    }
    if (cleanSlug.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      setCreateError(
        "Organization slug must contain 2–80 lowercase letters, numbers, or hyphens."
      );
      return;
    }

    setCreateLoading(true);
    try {
      const response = await fetch("/api/onboarding/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          slug: cleanSlug,
          orgType,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setCreateError(payload.error ?? "Unable to create organization.");
        return;
      }

      setActionSuccess("Organization created. Loading your workspace profile...");
      router.refresh();
    } catch {
      setCreateError("Network error while creating organization.");
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleAcceptInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJoinError(null);
    setActionSuccess(null);

    const cleanToken = extractInviteToken(inviteToken);
    if (cleanToken.length < 16) {
      setJoinError("Please enter a valid invitation token or invitation link.");
      return;
    }

    setJoinLoading(true);
    try {
      const response = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: cleanToken }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setJoinError(payload.error ?? "Unable to accept invitation.");
        return;
      }

      setActionSuccess("Invitation accepted. Loading your organization profile...");
      router.refresh();
    } catch {
      setJoinError("Network error while accepting invitation.");
    } finally {
      setJoinLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-light-grey bg-cream/65 px-4 py-3 text-xs text-charcoal-muted">
        <span>
          Signed in as <strong className="text-charcoal">{session.email}</strong>
        </span>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="font-semibold text-charcoal underline decoration-sage underline-offset-4 hover:text-sage-deep"
          >
            Sign out
          </button>
        </form>
      </div>

      {actionSuccess && <AuthAlert variant="success" message={actionSuccess} />}

      <div
        role="tablist"
        aria-label="Onboarding options"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-light-grey bg-ivory p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "create"}
          onClick={() => setActiveTab("create")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "create"
              ? "bg-white text-charcoal shadow-xs"
              : "text-charcoal-muted hover:text-charcoal"
          }`}
        >
          Create organization
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "join"}
          onClick={() => setActiveTab("join")}
          className={`rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "join"
              ? "bg-white text-charcoal shadow-xs"
              : "text-charcoal-muted hover:text-charcoal"
          }`}
        >
          Join with invite token
        </button>
      </div>

      {activeTab === "create" ? (
        <form onSubmit={handleCreateOrganization} noValidate className="space-y-5">
          {createError && <AuthAlert variant="error" message={createError} />}

          <div>
            <label
              htmlFor="org-name"
              className="block text-sm font-medium text-charcoal"
            >
              Organization or facility name
            </label>
            <input
              id="org-name"
              name="orgName"
              type="text"
              required
              disabled={createLoading}
              value={orgName}
              onChange={(e) => {
                const nextName = e.target.value;
                setOrgName(nextName);
                if (!slugEdited) {
                  setOrgSlug(toSlug(nextName));
                }
              }}
              placeholder="Maple Residency Hostel"
              className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="org-slug"
                className="block text-sm font-medium text-charcoal"
              >
                Workspace slug
              </label>
              <input
                id="org-slug"
                name="orgSlug"
                type="text"
                required
                disabled={createLoading}
                value={orgSlug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setOrgSlug(toSlug(e.target.value));
                }}
                placeholder="maple-residency"
                className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 font-mono text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="org-type"
                className="block text-sm font-medium text-charcoal"
              >
                Facility type
              </label>
              <select
                id="org-type"
                name="orgType"
                disabled={createLoading}
                value={orgType}
                onChange={(e) => setOrgType(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
              >
                {ORG_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-charcoal-subtle">
            Creating a new organization provisions default maintenance
            departments (Plumbing, Electrical, HVAC, Carpentry, IT &amp;
            Network, General Maintenance) and assigns your account as its
            organization administrator.
          </p>

          <button
            type="submit"
            disabled={createLoading}
            className="w-full rounded-full bg-charcoal px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {createLoading ? "Creating organization..." : "Create organization"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleAcceptInvite} noValidate className="space-y-5">
          {joinError && <AuthAlert variant="error" message={joinError} />}

          <div className="rounded-2xl border border-light-grey bg-cream/60 p-4 text-xs leading-relaxed text-charcoal-muted">
            Paste the invitation token issued by your organization
            administrator. Your role (Reporter or Technician) is verified
            server-side from the invitation tied to{" "}
            <strong className="text-charcoal">{session.email}</strong>.
          </div>

          <div>
            <label
              htmlFor="invite-token"
              className="block text-sm font-medium text-charcoal"
            >
              Invitation token
            </label>
            <input
              id="invite-token"
              name="inviteToken"
              type="text"
              required
              disabled={joinLoading}
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="Paste your invitation token"
              className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 font-mono text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={joinLoading}
            className="w-full rounded-full bg-charcoal px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {joinLoading ? "Verifying invitation..." : "Join organization"}
          </button>
        </form>
      )}
    </div>
  );
}
