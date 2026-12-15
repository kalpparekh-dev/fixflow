import type { Metadata } from "next";
import { Suspense } from "react";
import {
  OrganizationSettingsWorkspace,
  type AdminDepartmentRow,
  type AdminLocationRow,
  type OrgSettingsData,
} from "@/components/admin/organization-settings-workspace";
import { AuthAlert } from "@/components/auth/auth-alert";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { requireRoleDashboardSession } from "@/lib/auth/web-auth";
import { getUserNotificationsPreview } from "@/lib/dashboard/queries";
import { getAppBaseUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Organization Settings — FixFlow",
  description:
    "Manage organization profile, departments, SLAs, locations, and QR reporting tokens.",
};

async function AdminSettingsContent() {
  const session = await requireRoleDashboardSession(
    "admin",
    "/dashboard/admin/settings"
  );
  const orgId = session.profile.organizationId;
  const supabase = await createClient();

  const [orgRes, deptsRes, locsRes, notifications] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, name, slug, org_type, is_active, settings, created_at, updated_at")
      .eq("id", orgId)
      .single(),
    supabase
      .from("departments")
      .select("id, name, code, description, sla_hours, is_active")
      .eq("organization_id", orgId)
      .order("name", { ascending: true }),
    supabase
      .from("locations")
      .select(
        "id, parent_location_id, name, building, floor, room_code, qr_token, is_active"
      )
      .eq("organization_id", orgId)
      .order("name", { ascending: true }),
    getUserNotificationsPreview(session.userId, orgId),
  ]);

  const orgRow = orgRes.data;
  const settingsObj =
    orgRow?.settings &&
    typeof orgRow.settings === "object" &&
    !Array.isArray(orgRow.settings)
      ? (orgRow.settings as Record<string, unknown>)
      : {};

  const initialOrg: OrgSettingsData | null = orgRow
    ? {
        id: orgRow.id,
        name: orgRow.name,
        slug: orgRow.slug,
        orgType: orgRow.org_type,
        isActive: orgRow.is_active,
        supportEmail:
          typeof settingsObj.supportEmail === "string"
            ? settingsObj.supportEmail
            : "",
        facilityAddress:
          typeof settingsObj.facilityAddress === "string"
            ? settingsObj.facilityAddress
            : "",
        maintenanceNotes:
          typeof settingsObj.maintenanceNotes === "string"
            ? settingsObj.maintenanceNotes
            : "",
        createdAt: orgRow.created_at,
        updatedAt: orgRow.updated_at,
      }
    : null;

  const initialDepartments: AdminDepartmentRow[] = (deptsRes.data ?? []).map(
    (d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      description: d.description,
      slaHours: d.sla_hours,
      isActive: d.is_active,
    })
  );

  const initialLocations: AdminLocationRow[] = (locsRes.data ?? []).map(
    (l) => ({
      id: l.id,
      parentLocationId: l.parent_location_id,
      name: l.name,
      building: l.building,
      floor: l.floor,
      roomCode: l.room_code,
      qrToken: l.qr_token,
      isActive: l.is_active,
    })
  );

  let appBaseUrl = "";
  try {
    appBaseUrl = getAppBaseUrl();
  } catch {
    appBaseUrl = "";
  }

  return (
    <DashboardShell
      session={session}
      pageTitle="Organization Settings"
      pageSubtitle="Configure workspace profile, maintenance departments, SLA targets, and QR locations"
      notifications={notifications}
    >
      {!initialOrg || orgRes.error ? (
        <AuthAlert
          variant="error"
          message="Unable to load organization settings right now."
        />
      ) : (
        <OrganizationSettingsWorkspace
          initialOrg={initialOrg}
          initialDepartments={initialDepartments}
          initialLocations={initialLocations}
          appBaseUrl={appBaseUrl}
          isProductionEnv={process.env.NODE_ENV === "production"}
        />
      )}
    </DashboardShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
