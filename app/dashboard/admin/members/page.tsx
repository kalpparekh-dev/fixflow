import type { Metadata } from "next";
import { Suspense } from "react";
import {
  MembersManagementWorkspace,
  type OrgDepartmentChoice,
  type OrgInviteRow,
  type OrgMemberRow,
} from "@/components/admin/members-management-workspace";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Members & Invitations — FixFlow",
  description:
    "Manage organization members, roles, departments, and pending invitations.",
};

async function AdminMembersContent() {
  const session = await requireRoleDashboardSession(
    "admin",
    "/dashboard/admin/members"
  );
  const orgId = session.profile.organizationId;
  const supabase = await createClient();

  const [membersRes, adminCountRes, deptsRes, invitesRes, notifications] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, full_name, email, role, department_id, is_active, created_at",
          { count: "exact" }
        )
        .eq("organization_id", orgId)
        .order("role", { ascending: true })
        .order("full_name", { ascending: true })
        .order("created_at", { ascending: true })
        .range(0, 19),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", orgId)
        .eq("role", "admin")
        .eq("is_active", true),
      supabase
        .from("departments")
        .select("id, name, code, is_active")
        .eq("organization_id", orgId)
        .order("name", { ascending: true }),
      supabase
        .from("organization_invites")
        .select(
          "id, email, role, department_id, expires_at, accepted_at, revoked_at, created_at"
        )
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(100),
      getUserNotificationsPreview(session.userId, orgId),
    ]);

  const departments: OrgDepartmentChoice[] = (deptsRes.data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    code: d.code,
    isActive: d.is_active,
  }));
  const deptNameMap = new Map(departments.map((d) => [d.id, d.name]));

  const initialMembers: OrgMemberRow[] = (membersRes.data ?? []).map((m) => ({
    id: m.id,
    fullName: m.full_name?.trim() || m.email,
    email: m.email,
    role: m.role,
    departmentId: m.department_id,
    departmentName: m.department_id
      ? (deptNameMap.get(m.department_id) ?? null)
      : null,
    isActive: m.is_active,
    createdAt: m.created_at,
  }));

  const total = membersRes.count ?? initialMembers.length;
  const initialInvites: OrgInviteRow[] = (invitesRes.data ?? []).map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    departmentId: inv.department_id,
    expiresAt: inv.expires_at,
    acceptedAt: inv.accepted_at,
    revokedAt: inv.revoked_at,
    createdAt: inv.created_at,
  }));

  return (
    <DashboardShell
      session={session}
      pageTitle="Members & Invitations"
      pageSubtitle="Manage organization staff roles, department assignments, and onboarding invitations"
      notifications={notifications}
    >
      <MembersManagementWorkspace
        currentUserId={session.userId}
        initialMembers={initialMembers}
        initialPagination={{
          page: 1,
          pageSize: 20,
          total,
          totalPages: Math.max(1, Math.ceil(total / 20)),
        }}
        initialActiveAdminCount={adminCountRes.count ?? 1}
        departments={departments}
        initialInvites={initialInvites}
      />
    </DashboardShell>
  );
}

export default function AdminMembersPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminMembersContent />
    </Suspense>
  );
}
