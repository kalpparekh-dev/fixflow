"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDateTime } from "@/components/dashboard/formatters";
import { QrCodeModal, type QrModalLocation } from "@/components/admin/qr-code-modal";
import { buildLocationQrUrl } from "@/lib/qr/qrcode";

export interface OrgSettingsData {
  id: string;
  name: string;
  slug: string;
  orgType: string;
  isActive: boolean;
  supportEmail: string;
  facilityAddress: string;
  maintenanceNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDepartmentRow {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  slaHours: number;
  isActive: boolean;
}

export interface AdminLocationRow {
  id: string;
  parentLocationId: string | null;
  name: string;
  building: string | null;
  floor: string | null;
  roomCode: string | null;
  qrToken: string;
  isActive: boolean;
}

interface OrganizationSettingsWorkspaceProps {
  initialOrg: OrgSettingsData;
  initialDepartments: AdminDepartmentRow[];
  initialLocations: AdminLocationRow[];
  appBaseUrl: string;
  isProductionEnv: boolean;
}

const ORG_TYPE_OPTIONS = [
  { value: "college", label: "College / University" },
  { value: "hostel", label: "Student Hostel" },
  { value: "apartment_society", label: "Apartment Society" },
  { value: "office", label: "Office / Workplace" },
  { value: "other", label: "Other Facility" },
] as const;

export function OrganizationSettingsWorkspace({
  initialOrg,
  initialDepartments,
  initialLocations,
  appBaseUrl,
  isProductionEnv,
}: OrganizationSettingsWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "general" | "departments" | "locations"
  >("general");

  // --- General Organization Settings state ---
  const [name, setName] = useState(initialOrg.name);
  const [slug, setSlug] = useState(initialOrg.slug);
  const [orgType, setOrgType] = useState(initialOrg.orgType);
  const [supportEmail, setSupportEmail] = useState(initialOrg.supportEmail);
  const [facilityAddress, setFacilityAddress] = useState(
    initialOrg.facilityAddress
  );
  const [maintenanceNotes, setMaintenanceNotes] = useState(
    initialOrg.maintenanceNotes
  );
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [orgSuccess, setOrgSuccess] = useState<string | null>(null);

  // --- Departments state ---
  const [departments, setDepartments] = useState(initialDepartments);
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptSla, setNewDeptSla] = useState("24");
  const [newDeptDesc, setNewDeptDesc] = useState("");
  const [deptBusy, setDeptBusy] = useState(false);
  const [deptError, setDeptError] = useState<string | null>(null);
  const [deptSuccess, setDeptSuccess] = useState<string | null>(null);

  // --- Locations state ---
  const [locations, setLocations] = useState(initialLocations);
  const [newLocName, setNewLocName] = useState("");
  const [newLocBuilding, setNewLocBuilding] = useState("");
  const [newLocFloor, setNewLocFloor] = useState("");
  const [newLocRoom, setNewLocRoom] = useState("");
  const [newLocParentId, setNewLocParentId] = useState("");
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [locSuccess, setLocSuccess] = useState<string | null>(null);
  const [copiedQrId, setCopiedQrId] = useState<string | null>(null);
  const [selectedQrLocId, setSelectedQrLocId] = useState<string | null>(null);
  const selectedQrLoc: QrModalLocation | null = selectedQrLocId
    ? locations.find((l) => l.id === selectedQrLocId) ?? null
    : null;

  function resetOrgForm() {
    setName(initialOrg.name);
    setSlug(initialOrg.slug);
    setOrgType(initialOrg.orgType);
    setSupportEmail(initialOrg.supportEmail);
    setFacilityAddress(initialOrg.facilityAddress);
    setMaintenanceNotes(initialOrg.maintenanceNotes);
    setOrgError(null);
    setOrgSuccess(null);
  }

  async function handleSaveOrg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (orgSaving) return;
    setOrgError(null);
    setOrgSuccess(null);

    const trimmedName = name.trim();
    const trimmedSlug = slug.trim().toLowerCase();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setOrgError("Organization name must be between 2 and 120 characters.");
      return;
    }
    if (
      trimmedSlug.length < 2 ||
      trimmedSlug.length > 80 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)
    ) {
      setOrgError(
        "Organization slug must be 2-80 lowercase letters, numbers, and hyphens."
      );
      return;
    }

    setOrgSaving(true);
    try {
      const res = await fetch("/api/organization/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          slug: trimmedSlug,
          orgType,
          settings: {
            supportEmail: supportEmail.trim() || null,
            facilityAddress: facilityAddress.trim() || null,
            maintenanceNotes: maintenanceNotes.trim() || null,
          },
        }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setOrgError(payload.error ?? "Unable to save organization settings.");
        return;
      }

      setOrgSuccess("Organization settings updated.");
      router.refresh();
    } catch {
      setOrgError("Network error while updating organization settings.");
    } finally {
      setOrgSaving(false);
    }
  }

  async function handleCreateDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deptBusy) return;
    setDeptError(null);
    setDeptSuccess(null);

    const slaNum = Number(newDeptSla);
    if (!Number.isInteger(slaNum) || slaNum < 1 || slaNum > 720) {
      setDeptError("SLA hours must be a whole number between 1 and 720.");
      return;
    }

    setDeptBusy(true);
    try {
      const res = await fetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newDeptName.trim(),
          code: newDeptCode.trim() || null,
          slaHours: slaNum,
          description: newDeptDesc.trim() || null,
        }),
      });

      const payload = (await res.json()) as {
        department?: {
          id: string;
          name: string;
          code: string | null;
          description: string | null;
          sla_hours: number;
          is_active: boolean;
        };
        error?: string;
      };

      if (!res.ok || !payload.department) {
        setDeptError(payload.error ?? "Unable to create department.");
        return;
      }

      const created = payload.department;
      setDepartments((prev) =>
        [
          ...prev,
          {
            id: created.id,
            name: created.name,
            code: created.code,
            description: created.description,
            slaHours: created.sla_hours,
            isActive: created.is_active,
          },
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewDeptName("");
      setNewDeptCode("");
      setNewDeptSla("24");
      setNewDeptDesc("");
      setDeptSuccess(`Department "${created.name}" created.`);
      router.refresh();
    } catch {
      setDeptError("Network error while creating department.");
    } finally {
      setDeptBusy(false);
    }
  }

  async function handleToggleDepartmentActive(dept: AdminDepartmentRow) {
    if (deptBusy) return;
    setDeptBusy(true);
    setDeptError(null);
    setDeptSuccess(null);

    try {
      const res = await fetch(`/api/departments/${dept.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !dept.isActive }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeptError(payload.error ?? "Unable to update department.");
        return;
      }

      setDepartments((prev) =>
        prev.map((d) =>
          d.id === dept.id ? { ...d, isActive: !dept.isActive } : d
        )
      );
      setDeptSuccess(
        `Department "${dept.name}" ${!dept.isActive ? "reactivated" : "deactivated"}.`
      );
      router.refresh();
    } catch {
      setDeptError("Network error while updating department.");
    } finally {
      setDeptBusy(false);
    }
  }

  async function handleDeleteDepartment(dept: AdminDepartmentRow) {
    if (deptBusy) return;
    setDeptBusy(true);
    setDeptError(null);
    setDeptSuccess(null);

    try {
      const res = await fetch(`/api/departments/${dept.id}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDeptError(payload.error ?? "Unable to delete department.");
        return;
      }

      setDepartments((prev) => prev.filter((d) => d.id !== dept.id));
      setDeptSuccess(`Department "${dept.name}" deleted.`);
      router.refresh();
    } catch {
      setDeptError("Network error while deleting department.");
    } finally {
      setDeptBusy(false);
    }
  }

  async function handleCreateLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locBusy) return;
    setLocError(null);
    setLocSuccess(null);

    setLocBusy(true);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newLocName.trim(),
          building: newLocBuilding.trim() || null,
          floor: newLocFloor.trim() || null,
          roomCode: newLocRoom.trim() || null,
          parentLocationId: newLocParentId || null,
        }),
      });

      const payload = (await res.json()) as {
        location?: {
          id: string;
          parent_location_id: string | null;
          name: string;
          building: string | null;
          floor: string | null;
          room_code: string | null;
          qr_token: string;
          is_active: boolean;
        };
        error?: string;
      };

      if (!res.ok || !payload.location) {
        setLocError(payload.error ?? "Unable to create location.");
        return;
      }

      const created = payload.location;
      setLocations((prev) =>
        [
          ...prev,
          {
            id: created.id,
            parentLocationId: created.parent_location_id,
            name: created.name,
            building: created.building,
            floor: created.floor,
            roomCode: created.room_code,
            qrToken: created.qr_token,
            isActive: created.is_active,
          },
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
      setNewLocName("");
      setNewLocBuilding("");
      setNewLocFloor("");
      setNewLocRoom("");
      setNewLocParentId("");
      setLocSuccess(`Location "${created.name}" created with QR token.`);
      router.refresh();
    } catch {
      setLocError("Network error while creating location.");
    } finally {
      setLocBusy(false);
    }
  }

  async function handleToggleLocationActive(loc: AdminLocationRow) {
    if (locBusy) return;
    setLocBusy(true);
    setLocError(null);
    setLocSuccess(null);

    try {
      const res = await fetch(`/api/locations/${loc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !loc.isActive }),
      });

      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setLocError(payload.error ?? "Unable to update location.");
        return;
      }

      setLocations((prev) =>
        prev.map((item) =>
          item.id === loc.id ? { ...item, isActive: !loc.isActive } : item
        )
      );
      setLocSuccess(
        `Location "${loc.name}" ${!loc.isActive ? "reactivated" : "deactivated"}.`
      );
      router.refresh();
    } catch {
      setLocError("Network error while updating location.");
    } finally {
      setLocBusy(false);
    }
  }

  async function handleRotateQr(loc: AdminLocationRow) {
    if (locBusy) return;
    setLocBusy(true);
    setLocError(null);
    setLocSuccess(null);

    try {
      const res = await fetch(`/api/locations/${loc.id}/qr`, {
        method: "POST",
      });
      const payload = (await res.json()) as {
        qrToken?: string;
        error?: string;
      };

      if (!res.ok || !payload.qrToken) {
        setLocError(payload.error ?? "Unable to rotate QR token.");
        return;
      }

      setLocations((prev) =>
        prev.map((item) =>
          item.id === loc.id ? { ...item, qrToken: payload.qrToken! } : item
        )
      );
      setLocSuccess(`QR token rotated for "${loc.name}".`);
      router.refresh();
    } catch {
      setLocError("Network error while rotating QR token.");
    } finally {
      setLocBusy(false);
    }
  }

  async function handleDeleteLocation(loc: AdminLocationRow) {
    if (locBusy) return;
    setLocBusy(true);
    setLocError(null);
    setLocSuccess(null);

    try {
      const res = await fetch(`/api/locations/${loc.id}`, {
        method: "DELETE",
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) {
        setLocError(payload.error ?? "Unable to delete location.");
        return;
      }

      setLocations((prev) => prev.filter((item) => item.id !== loc.id));
      setLocSuccess(`Location "${loc.name}" deleted.`);
      router.refresh();
    } catch {
      setLocError("Network error while deleting location.");
    } finally {
      setLocBusy(false);
    }
  }

  function handleCopyQrPath(loc: AdminLocationRow) {
    if (!loc.isActive) {
      setLocError("Activate this location before copying its QR URL.");
      return;
    }
    const res = buildLocationQrUrl({
      token: loc.qrToken,
      serverAppBaseUrl: appBaseUrl,
      browserOrigin: typeof window !== "undefined" ? window.location.origin : null,
      isProduction: isProductionEnv,
    });
    if (!res.ok) {
      setLocError(res.error);
      return;
    }
    setLocError(null);
    void navigator.clipboard?.writeText(res.url);
    setCopiedQrId(loc.id);
    setTimeout(() => setCopiedQrId(null), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Organization settings sections"
        className="flex flex-wrap gap-2 rounded-3xl border border-light-grey bg-white p-3 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.08)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "general"}
          onClick={() => setActiveTab("general")}
          className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
            activeTab === "general"
              ? "bg-charcoal text-white"
              : "bg-ivory text-charcoal hover:bg-cream"
          }`}
        >
          Organization Profile
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "departments"}
          onClick={() => setActiveTab("departments")}
          className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
            activeTab === "departments"
              ? "bg-charcoal text-white"
              : "bg-ivory text-charcoal hover:bg-cream"
          }`}
        >
          Departments ({departments.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "locations"}
          onClick={() => setActiveTab("locations")}
          className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
            activeTab === "locations"
              ? "bg-charcoal text-white"
              : "bg-ivory text-charcoal hover:bg-cream"
          }`}
        >
          Locations &amp; QR ({locations.length})
        </button>
      </div>

      {/* Tab 1: Organization Profile */}
      {activeTab === "general" && (
        <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-grey pb-4">
            <div>
              <h2 className="text-base font-semibold text-charcoal">
                Organization Profile &amp; Metadata
              </h2>
              <p className="mt-1 text-xs text-charcoal-muted">
                Update core organization details derived from your authenticated admin workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-sage bg-pale-mint/60 px-3 py-1 font-medium text-charcoal">
                {initialOrg.isActive ? "Active Workspace" : "Inactive"}
              </span>
              <span className="font-mono text-[11px] text-charcoal-subtle">
                Created {formatShortDateTime(initialOrg.createdAt)}
              </span>
            </div>
          </div>

          {orgError && <AuthAlert variant="error" message={orgError} />}
          {orgSuccess && <AuthAlert variant="success" message={orgSuccess} />}

          <form onSubmit={handleSaveOrg} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="org-name-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Organization Name
                </label>
                <input
                  id="org-name-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={orgSaving}
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="org-slug-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Organization Slug (Unique Identifier)
                </label>
                <input
                  id="org-slug-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  disabled={orgSaving}
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 font-mono text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-charcoal-subtle">
                  Lowercase letters, numbers, and hyphens only. Foreign keys use UUID so changing slug preserves all complaints.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="org-type-select"
                  className="block text-xs font-medium text-charcoal"
                >
                  Facility / Organization Type
                </label>
                <select
                  id="org-type-select"
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value)}
                  disabled={orgSaving}
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                >
                  {ORG_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="org-support-email"
                  className="block text-xs font-medium text-charcoal"
                >
                  Facility Helpdesk Email (optional)
                </label>
                <input
                  id="org-support-email"
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  disabled={orgSaving}
                  placeholder="facilities@organization.edu"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="org-address-input"
                className="block text-xs font-medium text-charcoal"
              >
                Campus / Facility Address (optional)
              </label>
              <input
                id="org-address-input"
                type="text"
                maxLength={240}
                value={facilityAddress}
                onChange={(e) => setFacilityAddress(e.target.value)}
                disabled={orgSaving}
                placeholder="Building address or campus details"
                className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="org-notes-input"
                className="block text-xs font-medium text-charcoal"
              >
                Maintenance Desk Notes (optional)
              </label>
              <textarea
                id="org-notes-input"
                rows={3}
                maxLength={500}
                value={maintenanceNotes}
                onChange={(e) => setMaintenanceNotes(e.target.value)}
                disabled={orgSaving}
                placeholder="Operating hours, emergency escalation info, or SLA notes..."
                className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-light-grey pt-4">
              <span className="font-mono text-[11px] text-charcoal-subtle">
                Last updated: {formatShortDateTime(initialOrg.updatedAt)}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetOrgForm}
                  disabled={orgSaving}
                  className="rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:bg-cream disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orgSaving}
                  className="rounded-full bg-charcoal px-5 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                >
                  {orgSaving ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Tab 2: Departments */}
      {activeTab === "departments" && (
        <div className="space-y-6">
          <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-4">
            <div className="border-b border-light-grey pb-3">
              <h2 className="text-base font-semibold text-charcoal">
                Add Department
              </h2>
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Configure maintenance teams and SLA response targets (1–720 hours).
              </p>
            </div>

            {deptError && <AuthAlert variant="error" message={deptError} />}
            {deptSuccess && (
              <AuthAlert variant="success" message={deptSuccess} />
            )}

            <form
              onSubmit={handleCreateDepartment}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div>
                <label
                  htmlFor="dept-name-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Department Name
                </label>
                <input
                  id="dept-name-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  disabled={deptBusy}
                  placeholder="e.g. Electrical"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="dept-code-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Code (optional)
                </label>
                <input
                  id="dept-code-input"
                  type="text"
                  maxLength={16}
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                  disabled={deptBusy}
                  placeholder="ELEC"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 font-mono text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="dept-sla-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  SLA Hours
                </label>
                <input
                  id="dept-sla-input"
                  type="number"
                  min={1}
                  max={720}
                  required
                  value={newDeptSla}
                  onChange={(e) => setNewDeptSla(e.target.value)}
                  disabled={deptBusy}
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 font-mono text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={deptBusy}
                  className="w-full rounded-full bg-charcoal px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                >
                  {deptBusy ? "Saving..." : "Create Department"}
                </button>
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  maxLength={500}
                  value={newDeptDesc}
                  onChange={(e) => setNewDeptDesc(e.target.value)}
                  disabled={deptBusy}
                  placeholder="Optional description of scope and responsibilities"
                  aria-label="Department description"
                  className="w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-xs text-charcoal placeholder:text-charcoal-subtle focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
            </form>
          </section>

          <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
            <h3 className="border-b border-light-grey pb-3 text-base font-semibold text-charcoal">
              Configured Departments
            </h3>

            {departments.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-xs text-charcoal-muted">
                No departments configured yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-light-grey text-charcoal-subtle">
                      <th className="py-2.5 pr-3 font-medium">Department</th>
                      <th className="py-2.5 px-2 font-medium">Code</th>
                      <th className="py-2.5 px-2 font-medium">SLA</th>
                      <th className="py-2.5 px-2 font-medium">Status</th>
                      <th className="py-2.5 pl-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-grey">
                    {departments.map((dept) => (
                      <tr key={dept.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-charcoal">
                            {dept.name}
                          </p>
                          {dept.description && (
                            <p className="text-[11px] text-charcoal-subtle">
                              {dept.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2 font-mono text-charcoal-muted">
                          {dept.code ?? "—"}
                        </td>
                        <td className="py-3 px-2 font-mono text-charcoal">
                          {dept.slaHours}h
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                              dept.isActive
                                ? "border-sage bg-pale-mint/60 text-charcoal"
                                : "border-light-grey bg-light-grey text-charcoal-muted"
                            }`}
                          >
                            {dept.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 pl-2 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleDepartmentActive(dept)}
                            disabled={deptBusy}
                            className="rounded-full border border-light-grey bg-ivory px-3 py-1 text-[11px] font-medium text-charcoal hover:border-sage"
                          >
                            {dept.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDepartment(dept)}
                            disabled={deptBusy}
                            className="rounded-full border border-[#E6C5C5] bg-white px-3 py-1 text-[11px] font-medium text-[#7A2727] hover:bg-[#FBF4F4]"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 3: Locations & QR */}
      {activeTab === "locations" && (
        <div className="space-y-6">
          <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] space-y-4">
            <div className="border-b border-light-grey pb-3">
              <h2 className="text-base font-semibold text-charcoal">
                Add Facility Location
              </h2>
              <p className="mt-0.5 text-xs text-charcoal-muted">
                Create buildings, floors, or rooms with cryptographic QR reporting tokens.
              </p>
            </div>

            {locError && <AuthAlert variant="error" message={locError} />}
            {locSuccess && <AuthAlert variant="success" message={locSuccess} />}

            <form
              onSubmit={handleCreateLocation}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              <div>
                <label
                  htmlFor="loc-name-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Location Name
                </label>
                <input
                  id="loc-name-input"
                  type="text"
                  required
                  minLength={1}
                  maxLength={120}
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  disabled={locBusy}
                  placeholder="e.g. Chemistry Lab 2"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="loc-building-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Building (optional)
                </label>
                <input
                  id="loc-building-input"
                  type="text"
                  maxLength={80}
                  value={newLocBuilding}
                  onChange={(e) => setNewLocBuilding(e.target.value)}
                  disabled={locBusy}
                  placeholder="Science Block"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="loc-floor-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Floor (optional)
                </label>
                <input
                  id="loc-floor-input"
                  type="text"
                  maxLength={40}
                  value={newLocFloor}
                  onChange={(e) => setNewLocFloor(e.target.value)}
                  disabled={locBusy}
                  placeholder="2"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="loc-room-input"
                  className="block text-xs font-medium text-charcoal"
                >
                  Room Code (optional)
                </label>
                <input
                  id="loc-room-input"
                  type="text"
                  maxLength={40}
                  value={newLocRoom}
                  onChange={(e) => setNewLocRoom(e.target.value)}
                  disabled={locBusy}
                  placeholder="SB-204"
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 font-mono text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="loc-parent-select"
                  className="block text-xs font-medium text-charcoal"
                >
                  Parent Location (optional)
                </label>
                <select
                  id="loc-parent-select"
                  value={newLocParentId}
                  onChange={(e) => setNewLocParentId(e.target.value)}
                  disabled={locBusy}
                  className="mt-1.5 w-full rounded-2xl border border-light-grey bg-ivory/60 px-3.5 py-2 text-sm text-charcoal focus:border-sage focus:bg-white focus:outline-none"
                >
                  <option value="">None (Top-level)</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={locBusy}
                  className="w-full rounded-full bg-charcoal px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-charcoal/90 disabled:opacity-50"
                >
                  {locBusy ? "Saving..." : "Create Location"}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
            <h3 className="border-b border-light-grey pb-3 text-base font-semibold text-charcoal">
              Configured Locations &amp; QR Tokens
            </h3>

            {locations.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-xs text-charcoal-muted">
                No facility locations configured yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-light-grey text-charcoal-subtle">
                      <th className="py-2.5 pr-3 font-medium">Location</th>
                      <th className="py-2.5 px-2 font-medium">Room Code</th>
                      <th className="py-2.5 px-2 font-medium">Status</th>
                      <th className="py-2.5 px-2 font-medium">QR Lookup</th>
                      <th className="py-2.5 pl-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-grey">
                    {locations.map((loc) => (
                      <tr key={loc.id}>
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-charcoal">
                            {loc.name}
                          </p>
                          <p className="text-[11px] text-charcoal-subtle">
                            {[loc.building, loc.floor ? `Floor ${loc.floor}` : null]
                              .filter(Boolean)
                              .join(" · ") || "No building/floor tagged"}
                          </p>
                        </td>
                        <td className="py-3 px-2 font-mono text-charcoal-muted">
                          {loc.roomCode ?? "—"}
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                              loc.isActive
                                ? "border-sage bg-pale-mint/60 text-charcoal"
                                : "border-light-grey bg-light-grey text-charcoal-muted"
                            }`}
                          >
                            {loc.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap space-x-2">
                          {loc.isActive ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setSelectedQrLocId(loc.id)}
                                className="rounded-full border border-sage bg-mint px-3 py-1 text-[11px] font-medium text-charcoal hover:bg-sage/40"
                              >
                                View QR Code
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyQrPath(loc)}
                                className="rounded-full border border-light-grey bg-ivory px-3 py-1 text-[11px] font-medium text-charcoal hover:border-sage"
                              >
                                {copiedQrId === loc.id ? "Copied" : "Copy QR URL"}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRotateQr(loc)}
                                disabled={locBusy}
                                className="rounded-full border border-light-grey bg-white px-3 py-1 text-[11px] font-medium text-charcoal-muted hover:text-charcoal"
                              >
                                Rotate Token
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-charcoal-muted">
                              Inactive (QR disabled)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pl-2 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleLocationActive(loc)}
                            disabled={locBusy}
                            className="rounded-full border border-light-grey bg-ivory px-3 py-1 text-[11px] font-medium text-charcoal hover:border-sage"
                          >
                            {loc.isActive ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLocation(loc)}
                            disabled={locBusy}
                            className="rounded-full border border-[#E6C5C5] bg-white px-3 py-1 text-[11px] font-medium text-[#7A2727] hover:bg-[#FBF4F4]"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {selectedQrLoc && (
        <QrCodeModal
          location={selectedQrLoc}
          organizationName={initialOrg.name}
          serverAppBaseUrl={appBaseUrl}
          isProductionEnv={isProductionEnv}
          rotating={locBusy}
          onRotateToken={async (loc) => {
            const full = locations.find((item) => item.id === loc.id);
            if (full) await handleRotateQr(full);
          }}
          onClose={() => setSelectedQrLocId(null)}
        />
      )}
    </div>
  );
}
