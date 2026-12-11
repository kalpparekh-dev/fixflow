"use client";

import { useCallback, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import {
  formatShortDate,
  formatShortDateTime,
} from "@/components/dashboard/formatters";
import { RoleBadge } from "@/components/dashboard/status-badge";

export interface OrgMemberRow {
  id: string;
  fullName: string;
  email: string;
  role: string;
  departmentId: string | null;
  departmentName: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrgDepartmentChoice {
  id: string;
  name: string;
  code: string | null;
  isActive: boolean;
}

export interface OrgInviteRow {
  id: string;
  email: string;
  role: string;
  departmentId: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

interface MembersManagementWorkspaceProps {
  currentUserId: string;
  initialMembers: OrgMemberRow[];
  initialPagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  initialActiveAdminCount: number;
  departments: OrgDepartmentChoice[];
  initialInvites: OrgInviteRow[];
}

function resolveInviteStatus(inv: OrgInviteRow): {
  label: string;
  classes: string;
  isPending: boolean;
} {
  if (inv.acceptedAt) {
    return {
      label: "Accepted",
      classes: "border-sage bg-pale-mint/60 text-charcoal",
      isPending: false,
    };
  }
  if (inv.revokedAt) {
    return {
      label: "Revoked",
      classes: "border-light-grey bg-light-grey text-charcoal-muted",
      isPending: false,
    };
  }
  if (new Date(inv.expiresAt).getTime() <= Date.now()) {
    return {
      label: "Expired",
      classes: "border-[#E3C9B6] bg-[#FAF1EA] text-[#6E4427]",
      isPending: false,
    };
  }
  return {
    label: "Pending",
    classes: "border-sage/70 bg-cream text-charcoal",
    isPending: true,
  };
}

interface CreatedInviteDetails {
  id: string;
  email: string;
  role: "reporter" | "technician";
  expiresAt: string;
  url: string;
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to legacy textarea selection copy for restricted contexts.
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, value.length);
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function MembersManagementWorkspace({
  currentUserId,
  initialMembers,
  initialPagination,
  initialActiveAdminCount,
  departments,
  initialInvites,
}: MembersManagementWorkspaceProps) {
  const router = useRouter();

  // --- Members directory state ---
  const [members, setMembers] = useState(initialMembers);
  const [pagination, setPagination] = useState(initialPagination);
  const [activeAdminCount, setActiveAdminCount] = useState(
    initialActiveAdminCount
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [membersLoading, setMembersLoading] = useState(false);
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersSuccess, setMembersSuccess] = useState<string | null>(null);

  // --- Invitations state ---
  const [invites, setInvites] = useState(initialInvites);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"reporter" | "technician">(
    "technician"
  );
  const [inviteDeptId, setInviteDeptId] = useState("");
  const [inviteDays, setInviteDays] = useState("7");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [createdInviteDetails, setCreatedInviteDetails] =
    useState<CreatedInviteDetails | null>(null);
  const [inviteCopyStatus, setInviteCopyStatus] = useState<
    "idle" | "copied" | "failed"
  >("idle");

  const activeDepartments = departments.filter((d) => d.isActive);
  const deptNameMap = new Map(departments.map((d) => [d.id, d.name]));

  const fetchMembers = useCallback(
    async (opts: {
      page: number;
      q?: string;
      role?: string;
      departmentId?: string;
      status?: string;
    }) => {
      setMembersLoading(true);
      setMembersError(null);
      try {
        const qs = new URLSearchParams();
        qs.set("page", String(opts.page));
        qs.set("pageSize", String(pagination.pageSize));
        if (opts.q?.trim()) qs.set("q", opts.q.trim());
        if (opts.role) qs.set("role", opts.role);
        if (opts.departmentId) qs.set("departmentId", opts.departmentId);
        if (opts.status) qs.set("status", opts.status);

        const res = await fetch(`/api/admin/members?${qs.toString()}`);
        const payload = (await res.json()) as {
          members?: OrgMemberRow[];
          pagination?: typeof initialPagination;
          activeAdminCount?: number;
          error?: string;
        };

        if (!res.ok || !payload.members || !payload.pagination) {
          setMembersError(payload.error ?? "Unable to load members.");
          return;
        }

        setMembers(payload.members);
        setPagination(payload.pagination);
        if (typeof payload.activeAdminCount === "number") {
          setActiveAdminCount(payload.activeAdminCount);
        }
      } catch {
        setMembersError("Network error while loading organization members.");
      } finally {
        setMembersLoading(false);
      }
    },
    [pagination.pageSize]
  );

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchMembers({
      page: 1,
      q: searchQuery,
      role: roleFilter,
      departmentId: deptFilter,
      status: statusFilter,
    });
  }

  async function updateMember(
    member: OrgMemberRow,
    patch: { role?: string; departmentId?: string | null; isActive?: boolean }
  ) {
    if (busyMemberId) return;
    setBusyMemberId(member.id);
    setMembersError(null);
    setMembersSuccess(null);

    try {
      const res = await fetch(`/api/admin/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });

      const payload = (await res.json()) as {
        member?: {
          id: string;
          role: string;
          departmentId: string | null;
          isActive: boolean;
        };
        error?: string;
      };

      if (!res.ok || !payload.member) {
        setMembersError(payload.error ?? "Unable to update member.");
        return;
      }

      const updated = payload.member;
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id
            ? {
                ...m,
                role: updated.role,
                departmentId: updated.departmentId,
                departmentName: updated.departmentId
                  ? (deptNameMap.get(updated.departmentId) ?? null)
                  : null,
                isActive: updated.isActive,
              }
            : m
        )
      );
      setMembersSuccess(`Updated settings for ${member.fullName}.`);
      router.refresh();
    } catch {
      setMembersError("Network error while updating member.");
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleSendInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviteBusy) return;
    setInviteError(null);
    setInviteSuccess(null);
    setCreatedInviteDetails(null);
    setInviteCopyStatus("idle");

    const days = Number(inviteDays);
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      setInviteError("Invitation expiry must be between 1 and 30 days.");
      return;
    }

    setInviteBusy(true);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          departmentId: inviteDeptId || null,
          expiresInDays: days,
        }),
      });

      const payload = (await res.json()) as {
        invite?: {
          id: string;
          email: string;
          role: string;
          department_id: string | null;
          expires_at: string;
          created_at: string;
        };
        inviteToken?: string;
        error?: string;
      };

      if (!res.ok || !payload.invite) {
        setInviteError(payload.error ?? "Unable to create invitation.");
        return;
      }

      const created = payload.invite;
      setInvites((prev) => [
        {
          id: created.id,
          email: created.email,
          role: created.role,
          departmentId: created.department_id,
          expiresAt: created.expires_at,
          acceptedAt: null,
          revokedAt: null,
          createdAt: created.created_at,
        },
        ...prev,
      ]);

      if (payload.inviteToken) {
        const origin =
          typeof window !== "undefined" ? window.location.origin : "";
        const inviteUrl = `${origin}/onboarding?invite=${encodeURIComponent(payload.inviteToken)}`;
        setCreatedInviteDetails({
          id: created.id,
          email: created.email,
          role: created.role === "technician" ? "technician" : "reporter",
          expiresAt: created.expires_at,
          url: inviteUrl,
        });
      }

      setInviteEmail("");
      setInviteDeptId("");
      setInviteSuccess(`Invitation created for ${created.email}.`);
      router.refresh();
    } catch {
      setInviteError("Network error while creating invitation.");
    } finally {
      setInviteBusy(false);
    }
  }

  async function handleRevokeInvite(inv: OrgInviteRow) {
    if (inviteBusy) return;
    setInviteBusy(true);
    setInviteError(null);
    setInviteSuccess(null);

    try {
      const res = await fetch(`/api/invites/${inv.id}`, { method: "DELETE" });
      const payload = (await res.json()) as {
        invite?: { id: string; revoked_at: string };
        error?: string;
      };

      if (!res.ok || !payload.invite) {
        setInviteError(payload.error ?? "Unable to revoke invitation.");
        return;
      }

      setInvites((prev) =>
        prev.map((row) =>
          row.id === inv.id
            ? { ...row, revokedAt: payload.invite!.revoked_at }
            : row
        )
      );
      setInviteSuccess(`Revoked invitation for ${inv.email}.`);
      router.refresh();
    } catch {
      setInviteError("Network error while revoking invitation.");
    } finally {
      setInviteBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Members Directory */}
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-grey pb-4">
          <div>
            <h2 className="text-base font-semibold text-charcoal">
              Organization Members ({pagination.total})
            </h2>
            <p className="mt-1 text-xs text-charcoal-muted">
              Manage departments, Reporter/Technician roles, and active status. Administrator accounts ({activeAdminCount} active) are protected against demotion or last-admin lockout.
            </p>
          </div>
        </div>

        {/* Search + Filter Controls */}
        <form
          onSubmit={handleFilterSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name or email..."
            aria-label="Search members"
            className="rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-xs text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
          />

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="rounded-2xl border border-light-grey bg-ivory/60 px-3 py-2 text-xs text-charcoal focus:border-sage focus:bg-white focus:outline-none"
          >
            <option value="">All Roles</option>
            <option value="admin">Admin</option>
            <option value="technician">Technician</option>
            <option value="reporter">Reporter</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter by department"
            className="rounded-2xl border border-light-grey bg-ivory/60 px-3 py-2 text-xs text-charcoal focus:border-sage focus:bg-white focus:outline-none"
          >
            <option value="">All Departments</option>
            <option value="unassigned">Unassigned Department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by account status"
            className="rounded-2xl border border-light-grey bg-ivory/60 px-3 py-2 text-xs text-charcoal focus:border-sage focus:bg-white focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <button
            type="submit"
            disabled={membersLoading}
            className="rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
          >
            {membersLoading ? "Filtering..." : "Apply Filters"}
          </button>
        </form>

        {membersError && <AuthAlert variant="error" message={membersError} />}
        {membersSuccess && (
          <AuthAlert variant="success" message={membersSuccess} />
        )}

        {membersLoading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-2xl border border-light-grey bg-ivory/70"
              />
            ))}
          </div>
        ) : members.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-xs text-charcoal-muted">
            No organization members match the current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-light-grey text-charcoal-subtle">
                  <th className="py-2.5 pr-3 font-medium">Member</th>
                  <th className="py-2.5 px-2 font-medium">Role</th>
                  <th className="py-2.5 px-2 font-medium">Department</th>
                  <th className="py-2.5 px-2 font-medium">Joined</th>
                  <th className="py-2.5 px-2 font-medium">Status</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-grey">
                {members.map((member) => {
                  const isSelf = member.id === currentUserId;
                  const isAdminMember = member.role === "admin";
                  const isBusy = busyMemberId === member.id;
                  const protectDeactivate =
                    isSelf || (isAdminMember && activeAdminCount <= 1);

                  return (
                    <tr key={member.id}>
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-charcoal">
                          {member.fullName}
                          {isSelf && (
                            <span className="ml-1.5 text-[10px] font-normal text-charcoal-subtle">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-charcoal-subtle">
                          {member.email}
                        </p>
                      </td>

                      <td className="py-3 px-2">
                        {isAdminMember ? (
                          <div className="flex items-center gap-1.5">
                            <RoleBadge role="admin" />
                            <span className="text-[10px] text-charcoal-subtle">
                              Protected
                            </span>
                          </div>
                        ) : (
                          <select
                            value={member.role}
                            disabled={isBusy}
                            aria-label={`Role for ${member.fullName}`}
                            onChange={(e) =>
                              void updateMember(member, { role: e.target.value })
                            }
                            className="rounded-xl border border-light-grey bg-ivory px-2.5 py-1 text-xs font-medium text-charcoal focus:border-sage focus:outline-none disabled:opacity-50"
                          >
                            <option value="reporter">Reporter</option>
                            <option value="technician">Technician</option>
                          </select>
                        )}
                      </td>

                      <td className="py-3 px-2">
                        <select
                          value={member.departmentId ?? ""}
                          disabled={isBusy}
                          aria-label={`Department for ${member.fullName}`}
                          onChange={(e) =>
                            void updateMember(member, {
                              departmentId: e.target.value || null,
                            })
                          }
                          className="rounded-xl border border-light-grey bg-ivory px-2.5 py-1 text-xs text-charcoal focus:border-sage focus:outline-none disabled:opacity-50"
                        >
                          <option value="">Unassigned</option>
                          {activeDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-2 font-mono text-[11px] text-charcoal-subtle whitespace-nowrap">
                        {formatShortDate(member.createdAt)}
                      </td>

                      <td className="py-3 px-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            member.isActive
                              ? "border-sage bg-pale-mint/60 text-charcoal"
                              : "border-[#E6C5C5] bg-[#FBF4F4] text-[#7A2727]"
                          }`}
                        >
                          {member.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={
                            isBusy || (member.isActive && protectDeactivate)
                          }
                          onClick={() =>
                            void updateMember(member, {
                              isActive: !member.isActive,
                            })
                          }
                          className="rounded-full border border-light-grey bg-ivory px-3 py-1 text-[11px] font-medium text-charcoal transition-colors hover:border-sage disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {member.isActive ? "Deactivate" : "Reactivate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-light-grey pt-4 text-xs">
            <span className="text-charcoal-muted">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
              members)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={membersLoading || pagination.page <= 1}
                onClick={() =>
                  void fetchMembers({
                    page: pagination.page - 1,
                    q: searchQuery,
                    role: roleFilter,
                    departmentId: deptFilter,
                    status: statusFilter,
                  })
                }
                className="rounded-full border border-light-grey bg-ivory px-3.5 py-1.5 font-medium text-charcoal hover:border-sage disabled:opacity-45"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={
                  membersLoading || pagination.page >= pagination.totalPages
                }
                onClick={() =>
                  void fetchMembers({
                    page: pagination.page + 1,
                    q: searchQuery,
                    role: roleFilter,
                    departmentId: deptFilter,
                    status: statusFilter,
                  })
                }
                className="rounded-full border border-light-grey bg-ivory px-3.5 py-1.5 font-medium text-charcoal hover:border-sage disabled:opacity-45"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Invitations Section */}
      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-5">
        <div className="border-b border-light-grey pb-4">
          <h2 className="text-base font-semibold text-charcoal">
            Invite Members &amp; Pending Invitations
          </h2>
          <p className="mt-1 text-xs text-charcoal-muted">
            Invite Reporters or Technicians using SHA-256 hashed one-time onboarding tokens. Administrator invites are intentionally disallowed.
          </p>
        </div>

        {inviteError && <AuthAlert variant="error" message={inviteError} />}
        {inviteSuccess && (
          <AuthAlert variant="success" message={inviteSuccess} />
        )}

        {createdInviteDetails && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-sage bg-pale-mint/55 p-4 text-xs space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-charcoal">
                  One-Time Invitation Link Ready
                </p>
                <p className="mt-0.5 text-charcoal-muted">
                  For{" "}
                  <strong className="text-charcoal">
                    {createdInviteDetails.email}
                  </strong>{" "}
                  ({createdInviteDetails.role}) &middot; Expires{" "}
                  {new Date(createdInviteDetails.expiresAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatedInviteDetails(null);
                  setInviteCopyStatus("idle");
                }}
                className="rounded-full border border-light-grey bg-white px-3 py-1 text-[11px] font-medium text-charcoal transition-colors hover:border-charcoal/40 hover:bg-ivory"
              >
                Close
              </button>
            </div>

            <p className="leading-relaxed text-charcoal-muted">
              Only the SHA-256 hash of this token is stored in the database, so
              FixFlow cannot recover this URL later.{" "}
              <strong className="text-charcoal">
                Copy and share this link before closing this panel.
              </strong>
            </p>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                readOnly
                aria-label="Generated one-time invitation link"
                value={createdInviteDetails.url}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="w-full flex-1 rounded-xl border border-light-grey bg-white px-3 py-2 font-mono text-[11px] text-charcoal focus:border-sage focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  void copyTextToClipboard(createdInviteDetails.url).then(
                    (ok) => {
                      setInviteCopyStatus(ok ? "copied" : "failed");
                    }
                  );
                }}
                className="shrink-0 rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
              >
                {inviteCopyStatus === "copied" ? "Copied!" : "Copy Link"}
              </button>
            </div>

            {inviteCopyStatus === "copied" && (
              <p className="text-[11px] font-medium text-sage-deep">
                Invitation link copied to clipboard. Send it to{" "}
                {createdInviteDetails.email} before closing.
              </p>
            )}
            {inviteCopyStatus === "failed" && (
              <p className="text-[11px] font-medium text-red-700">
                Clipboard access was blocked by your browser. Click the URL box
                above and press Ctrl+C (or Cmd+C) to copy the full link before
                closing.
              </p>
            )}
          </div>
        )}

        <form
          onSubmit={handleSendInvite}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="lg:col-span-2">
            <label
              htmlFor="invite-email-input"
              className="block text-xs font-medium text-charcoal"
            >
              Invite Email
            </label>
            <input
              id="invite-email-input"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              disabled={inviteBusy}
              placeholder="technician@organization.edu"
              className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="invite-role-select"
              className="block text-xs font-medium text-charcoal"
            >
              Assigned Role
            </label>
            <select
              id="invite-role-select"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(
                  e.target.value === "reporter" ? "reporter" : "technician"
                )
              }
              disabled={inviteBusy}
              className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
            >
              <option value="technician">Technician</option>
              <option value="reporter">Reporter</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="invite-dept-select"
              className="block text-xs font-medium text-charcoal"
            >
              Department (optional)
            </label>
            <select
              id="invite-dept-select"
              value={inviteDeptId}
              onChange={(e) => setInviteDeptId(e.target.value)}
              disabled={inviteBusy}
              className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
            >
              <option value="">None</option>
              {activeDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="w-20">
              <label
                htmlFor="invite-days-input"
                className="block text-xs font-medium text-charcoal"
              >
                Days
              </label>
              <input
                id="invite-days-input"
                type="number"
                min={1}
                max={30}
                value={inviteDays}
                onChange={(e) => setInviteDays(e.target.value)}
                disabled={inviteBusy}
                className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-2.5 py-2 font-mono text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={inviteBusy}
              className="flex-1 rounded-full bg-charcoal px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
            >
              {inviteBusy ? "Sending..." : "Create Invite"}
            </button>
          </div>
        </form>

        {invites.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-6 text-center text-xs text-charcoal-muted">
            No invitations created yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-light-grey text-charcoal-subtle">
                  <th className="py-2.5 pr-3 font-medium">Invited Email</th>
                  <th className="py-2.5 px-2 font-medium">Role</th>
                  <th className="py-2.5 px-2 font-medium">Department</th>
                  <th className="py-2.5 px-2 font-medium">Status</th>
                  <th className="py-2.5 px-2 font-medium">Expires (UTC)</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-grey">
                {invites.map((inv) => {
                  const status = resolveInviteStatus(inv);
                  return (
                    <tr key={inv.id}>
                      <td className="py-3 pr-3 font-medium text-charcoal">
                        {inv.email}
                      </td>
                      <td className="py-3 px-2">
                        <RoleBadge role={inv.role} />
                      </td>
                      <td className="py-3 px-2 text-charcoal-muted">
                        {inv.departmentId
                          ? (deptNameMap.get(inv.departmentId) ?? "Department")
                          : "—"}
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.classes}`}
                        >
                          {status.label}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-mono text-[11px] text-charcoal-subtle whitespace-nowrap">
                        {formatShortDateTime(inv.expiresAt)}
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        {status.isPending ? (
                          <button
                            type="button"
                            onClick={() => void handleRevokeInvite(inv)}
                            disabled={inviteBusy}
                            className="rounded-full border border-[#E6C5C5] bg-white px-3 py-1 text-[11px] font-medium text-[#7A2727] hover:bg-[#FBF4F4]"
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="text-[11px] text-charcoal-subtle">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
