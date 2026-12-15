import {
  isValidUuid,
  VALID_COMPLAINT_CATEGORIES,
  VALID_COMPLAINT_STATUSES,
  VALID_PRIORITIES,
} from "@/lib/api/validation";
import type { DashboardAuthSession } from "@/lib/auth/web-auth";
import { QR_TOKEN_REGEX } from "@/lib/qr/qrcode";
import { createClient } from "@/lib/supabase/server";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 15;
const SIGNED_DOWNLOAD_TTL_SECONDS = 300;

export interface DepartmentOption {
  id: string;
  name: string;
  code: string | null;
  slaHours: number;
}

export interface LocationOption {
  id: string;
  name: string;
  building: string | null;
  floor: string | null;
  roomCode: string | null;
  label: string;
}

export interface ComplaintFormOptions {
  departments: DepartmentOption[];
  locations: LocationOption[];
  error: string | null;
}

export interface QrReportLocationContext {
  token: string;
  organizationName: string;
  location: LocationOption;
}

export interface ComplaintListFilters {
  q: string;
  status: string;
  priority: string;
  category: string;
  departmentId: string;
  locationId: string;
  dateFrom: string;
  dateTo: string;
  page: number;
}

export interface ComplaintListRow {
  id: string;
  ticketCode: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  assignmentStatus: string | null;
  departmentName: string | null;
  locationLabel: string | null;
  reporterName: string | null;
  dueAt: string | null;
  isOverdue: boolean;
  createdAt: string;
}

export interface ComplaintListResult {
  complaints: ComplaintListRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  departments: DepartmentOption[];
  locations: LocationOption[];
  error: string | null;
}

export interface ComplaintAttachmentItem {
  id: string;
  attachmentType: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  signedDownloadUrl: string | null;
}

export interface ComplaintTimelineItem {
  id: string;
  updateType: string;
  oldStatus: string | null;
  newStatus: string | null;
  message: string;
  isInternal: boolean;
  actorLabel: string;
  createdAt: string;
}

export interface ComplaintFeedbackItem {
  id: string;
  rating: number;
  resolvedConfirmed: boolean;
  comment: string | null;
  createdAt: string;
}

export interface EligibleTechnicianOption {
  id: string;
  name: string;
  email: string;
  departmentName: string | null;
}

export interface ComplaintDetailData {
  id: string;
  ticketCode: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  source: string;
  aiCategory: string | null;
  aiPriority: string | null;
  aiSummary: string | null;
  department: { id: string; name: string; code: string | null; slaHours: number } | null;
  locationLabel: string | null;
  reporter: { name: string; email: string | null } | null;
  isReporterOwner: boolean;
  assignedTechnician: {
    assignmentId: string;
    technicianId: string | null;
    isCurrentUser: boolean;
    name: string;
    assignmentStatus: string;
    assignedAt: string;
    acceptedAt: string | null;
    completedAt: string | null;
    notes: string | null;
  } | null;
  eligibleTechnicians: EligibleTechnicianOption[];
  feedback: ComplaintFeedbackItem | null;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
  attachments: ComplaintAttachmentItem[];
  timeline: ComplaintTimelineItem[];
}

function buildLocationLabel(loc: {
  name: string;
  building: string | null;
  floor: string | null;
  room_code: string | null;
}): string {
  const parts = [loc.building, loc.floor ? `Floor ${loc.floor}` : null, loc.room_code || loc.name].filter(
    Boolean
  );
  return parts.length > 0 ? parts.join(" · ") : loc.name;
}

function isComplaintOverdue(
  dueAt: string | null,
  status: string,
  resolvedAt: string | null,
  nowMs: number
): boolean {
  if (!dueAt || resolvedAt) return false;
  if (status === "resolved" || status === "closed") return false;
  return new Date(dueAt).getTime() < nowMs;
}

export async function getComplaintFormOptions(
  organizationId: string
): Promise<ComplaintFormOptions> {
  const supabase = await createClient();

  const [deptRes, locRes] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, code, sla_hours")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  if (deptRes.error || locRes.error) {
    return {
      departments: [],
      locations: [],
      error: "Unable to load organization departments and locations.",
    };
  }

  return {
    departments: (deptRes.data ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      slaHours: d.sla_hours,
    })),
    locations: (locRes.data ?? []).map((l) => ({
      id: l.id,
      name: l.name,
      building: l.building,
      floor: l.floor,
      roomCode: l.room_code,
      label: buildLocationLabel(l),
    })),
    error: null,
  };
}

export async function resolveActiveQrLocationForOrganization(
  organizationId: string,
  rawToken: string
): Promise<
  | { ok: true; location: LocationOption }
  | { ok: false; error: string }
> {
  const cleanToken = rawToken.trim();
  if (!QR_TOKEN_REGEX.test(cleanToken)) {
    return {
      ok: false,
      error:
        "This QR code link is invalid or malformed. Ask your facility administrator for an updated QR code.",
    };
  }

  const supabase = await createClient();
  const { data: loc, error } = await supabase
    .from("locations")
    .select("id, name, building, floor, room_code")
    .eq("organization_id", organizationId)
    .eq("qr_token", cleanToken)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: "Unable to verify the scanned QR location right now. Please try again.",
    };
  }

  if (!loc) {
    return {
      ok: false,
      error:
        "This QR location is invalid, has been rotated or deactivated, or does not belong to your organization.",
    };
  }

  return {
    ok: true,
    location: {
      id: loc.id,
      name: loc.name,
      building: loc.building,
      floor: loc.floor,
      roomCode: loc.room_code,
      label: buildLocationLabel(loc),
    },
  };
}

export async function getRoleScopedComplaintsList(
  session: DashboardAuthSession,
  rawFilters: Partial<ComplaintListFilters>
): Promise<ComplaintListResult> {
  const supabase = await createClient();
  const orgId = session.profile.organizationId;
  const role = session.profile.role;
  const nowMs = Date.now();

  const q = (rawFilters.q ?? "").trim().slice(0, 80);
  const status =
    rawFilters.status && VALID_COMPLAINT_STATUSES.has(rawFilters.status)
      ? rawFilters.status
      : "";
  const priority =
    rawFilters.priority && VALID_PRIORITIES.has(rawFilters.priority)
      ? rawFilters.priority
      : "";
  const category =
    rawFilters.category && VALID_COMPLAINT_CATEGORIES.has(rawFilters.category)
      ? rawFilters.category
      : "";
  const departmentId = isValidUuid(rawFilters.departmentId)
    ? rawFilters.departmentId.trim()
    : "";
  const locationId = isValidUuid(rawFilters.locationId)
    ? rawFilters.locationId.trim()
    : "";
  const dateFrom =
    rawFilters.dateFrom && DATE_ONLY_REGEX.test(rawFilters.dateFrom)
      ? rawFilters.dateFrom
      : "";
  const dateTo =
    rawFilters.dateTo && DATE_ONLY_REGEX.test(rawFilters.dateTo)
      ? rawFilters.dateTo
      : "";
  const page =
    typeof rawFilters.page === "number" &&
    Number.isInteger(rawFilters.page) &&
    rawFilters.page >= 1
      ? rawFilters.page
      : 1;

  const [options, assignmentsRes, profilesRes] = await Promise.all([
    getComplaintFormOptions(orgId),
    role === "technician"
      ? supabase
          .from("assignments")
          .select("complaint_id, status")
          .eq("organization_id", orgId)
          .eq("technician_id", session.userId)
          .eq("is_active", true)
      : Promise.resolve({ data: null, error: null }),
    role === "admin"
      ? supabase
          .from("profiles")
          .select("id, full_name, email")
          .eq("organization_id", orgId)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (options.error || assignmentsRes.error || profilesRes.error) {
    return {
      complaints: [],
      total: 0,
      page,
      pageSize: PAGE_SIZE,
      totalPages: 1,
      departments: options.departments,
      locations: options.locations,
      error: "Unable to load complaints list.",
    };
  }

  const assignmentStatusMap = new Map<string, string>();
  if (role === "technician" && assignmentsRes.data) {
    for (const a of assignmentsRes.data) {
      assignmentStatusMap.set(a.complaint_id, a.status);
    }
    if (assignmentStatusMap.size === 0) {
      return {
        complaints: [],
        total: 0,
        page: 1,
        pageSize: PAGE_SIZE,
        totalPages: 1,
        departments: options.departments,
        locations: options.locations,
        error: null,
      };
    }
  }

  const offset = (page - 1) * PAGE_SIZE;

  let query = supabase
    .from("complaints")
    .select(
      "id, ticket_code, title, category, priority, status, department_id, location_id, reporter_id, due_at, resolved_at, created_at",
      { count: "exact" }
    )
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);

  if (role === "reporter") {
    query = query.eq("reporter_id", session.userId);
  } else if (role === "technician") {
    query = query.in("id", Array.from(assignmentStatusMap.keys()));
  }

  if (status) {
    query = query.eq("status", status);
  }
  if (priority) {
    query = query.eq("priority", priority);
  }
  if (category) {
    query = query.eq("category", category);
  }
  if (departmentId) {
    query = query.eq("department_id", departmentId);
  }
  if (locationId) {
    query = query.eq("location_id", locationId);
  }
  if (dateFrom) {
    query = query.gte("created_at", `${dateFrom}T00:00:00.000Z`);
  }
  if (dateTo) {
    query = query.lte("created_at", `${dateTo}T23:59:59.999Z`);
  }
  if (q) {
    const safeQ = q.replace(/[%_,().*]/g, " ").trim();
    if (safeQ) {
      query = query.or(
        `ticket_code.ilike.%${safeQ}%,title.ilike.%${safeQ}%`
      );
    }
  }

  const { data, count, error } = await query;
  if (error) {
    return {
      complaints: [],
      total: 0,
      page,
      pageSize: PAGE_SIZE,
      totalPages: 1,
      departments: options.departments,
      locations: options.locations,
      error: "Unable to query complaints from Supabase.",
    };
  }

  const deptMap = new Map(options.departments.map((d) => [d.id, d.name]));
  const locMap = new Map(options.locations.map((l) => [l.id, l.label]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [
      p.id,
      p.full_name?.trim() || p.email,
    ])
  );

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return {
    complaints: (data ?? []).map((c) => ({
      id: c.id,
      ticketCode: c.ticket_code,
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      assignmentStatus:
        role === "technician" ? (assignmentStatusMap.get(c.id) ?? null) : null,
      departmentName: c.department_id ? (deptMap.get(c.department_id) ?? null) : null,
      locationLabel: c.location_id ? (locMap.get(c.location_id) ?? null) : null,
      reporterName:
        role === "admin" ? (profileMap.get(c.reporter_id) ?? null) : null,
      dueAt: c.due_at,
      isOverdue: isComplaintOverdue(c.due_at, c.status, c.resolved_at, nowMs),
      createdAt: c.created_at,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    totalPages,
    departments: options.departments,
    locations: options.locations,
    error: null,
  };
}

export async function getComplaintDetailById(
  session: DashboardAuthSession,
  rawComplaintId: string
): Promise<ComplaintDetailData | null> {
  if (!isValidUuid(rawComplaintId)) {
    return null;
  }

  const complaintId = rawComplaintId.trim();
  const orgId = session.profile.organizationId;
  const role = session.profile.role;
  const supabase = await createClient();
  const nowMs = Date.now();

  const { data: complaint, error: complaintError } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .eq("organization_id", orgId)
    .maybeSingle();

  if (complaintError || !complaint) {
    return null;
  }

  const [
    deptRes,
    locRes,
    assignmentRes,
    updatesRes,
    attachmentsRes,
    feedbackRes,
    profilesRes,
    departmentsListRes,
  ] = await Promise.all([
    complaint.department_id
      ? supabase
          .from("departments")
          .select("id, name, code, sla_hours")
          .eq("id", complaint.department_id)
          .eq("organization_id", orgId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    complaint.location_id
      ? supabase
          .from("locations")
          .select("name, building, floor, room_code")
          .eq("id", complaint.location_id)
          .eq("organization_id", orgId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("assignments")
      .select("id, technician_id, status, notes, created_at, accepted_at, completed_at")
      .eq("complaint_id", complaint.id)
      .eq("organization_id", orgId)
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("complaint_updates")
      .select(
        "id, actor_id, update_type, old_status, new_status, message, is_internal, created_at"
      )
      .eq("complaint_id", complaint.id)
      .eq("organization_id", orgId)
      .order("created_at", { ascending: true }),
    supabase
      .from("attachments")
      .select(
        "id, attachment_type, storage_bucket, storage_path, mime_type, size_bytes, created_at"
      )
      .eq("complaint_id", complaint.id)
      .eq("organization_id", orgId)
      .order("created_at", { ascending: true }),
    supabase
      .from("feedback")
      .select("id, rating, resolved_confirmed, comment, created_at")
      .eq("complaint_id", complaint.id)
      .eq("organization_id", orgId)
      .maybeSingle(),
    role === "admin" || role === "technician"
      ? supabase
          .from("profiles")
          .select("id, full_name, email, role, department_id, is_active")
          .eq("organization_id", orgId)
      : Promise.resolve({ data: null, error: null }),
    role === "admin"
      ? supabase
          .from("departments")
          .select("id, name")
          .eq("organization_id", orgId)
      : Promise.resolve({ data: null, error: null }),
  ]);

  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [
      p.id,
      {
        name: p.full_name?.trim() || p.email,
        email: p.email,
        role: p.role,
        departmentId: p.department_id,
        isActive: p.is_active,
      },
    ])
  );

  const deptNameMap = new Map(
    (departmentsListRes.data ?? []).map((d) => [d.id, d.name])
  );

  const eligibleTechnicians: EligibleTechnicianOption[] =
    role === "admin"
      ? (profilesRes.data ?? [])
          .filter((p) => p.role === "technician" && p.is_active)
          .map((p) => ({
            id: p.id,
            name: p.full_name?.trim() || p.email,
            email: p.email,
            departmentName: p.department_id
              ? (deptNameMap.get(p.department_id) ?? null)
              : null,
          }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];

  const attachments: ComplaintAttachmentItem[] = await Promise.all(
    (attachmentsRes.data ?? []).map(async (att) => {
      const { data: signed } = await supabase.storage
        .from(att.storage_bucket)
        .createSignedUrl(att.storage_path, SIGNED_DOWNLOAD_TTL_SECONDS);

      return {
        id: att.id,
        attachmentType: att.attachment_type,
        mimeType: att.mime_type,
        sizeBytes: att.size_bytes,
        createdAt: att.created_at,
        signedDownloadUrl: signed?.signedUrl ?? null,
      };
    })
  );

  const reporterInfo =
    role === "reporter"
      ? {
          name: session.profile.fullName || session.email,
          email: session.email,
        }
      : profileMap.has(complaint.reporter_id)
        ? {
            name: profileMap.get(complaint.reporter_id)!.name,
            email:
              role === "admin"
                ? profileMap.get(complaint.reporter_id)!.email
                : null,
          }
        : null;

  const activeAssign = assignmentRes.data;
  const assignedTechnician = activeAssign
    ? {
        assignmentId: activeAssign.id,
        technicianId: role === "reporter" ? null : activeAssign.technician_id,
        isCurrentUser: activeAssign.technician_id === session.userId,
        name:
          role === "reporter"
            ? "Assigned Maintenance Technician"
            : profileMap.get(activeAssign.technician_id)?.name ??
              "Assigned Technician",
        assignmentStatus: activeAssign.status,
        assignedAt: activeAssign.created_at,
        acceptedAt: activeAssign.accepted_at,
        completedAt: activeAssign.completed_at,
        notes: role === "reporter" ? null : activeAssign.notes,
      }
    : null;

  const timeline: ComplaintTimelineItem[] = (updatesRes.data ?? [])
    .filter((u) => !(role === "reporter" && u.is_internal))
    .map((u) => {
      let actorLabel = "System";
      if (u.actor_id) {
        if (u.actor_id === session.userId) {
          actorLabel = session.profile.fullName || "You";
        } else if (profileMap.has(u.actor_id)) {
          actorLabel = profileMap.get(u.actor_id)!.name;
        } else {
          actorLabel = "Organization Staff";
        }
      }

      return {
        id: u.id,
        updateType: u.update_type,
        oldStatus: u.old_status,
        newStatus: u.new_status,
        message: u.message,
        isInternal: u.is_internal,
        actorLabel,
        createdAt: u.created_at,
      };
    });

  const feedback: ComplaintFeedbackItem | null = feedbackRes.data
    ? {
        id: feedbackRes.data.id,
        rating: feedbackRes.data.rating,
        resolvedConfirmed: feedbackRes.data.resolved_confirmed,
        comment: feedbackRes.data.comment,
        createdAt: feedbackRes.data.created_at,
      }
    : null;

  return {
    id: complaint.id,
    ticketCode: complaint.ticket_code,
    title: complaint.title,
    description: complaint.description,
    category: complaint.category,
    priority: complaint.priority,
    status: complaint.status,
    source: complaint.source,
    aiCategory: complaint.ai_category,
    aiPriority: complaint.ai_priority,
    aiSummary: complaint.ai_summary,
    department: deptRes.data
      ? {
          id: deptRes.data.id,
          name: deptRes.data.name,
          code: deptRes.data.code,
          slaHours: deptRes.data.sla_hours,
        }
      : null,
    locationLabel: locRes.data ? buildLocationLabel(locRes.data) : null,
    reporter: reporterInfo,
    isReporterOwner: complaint.reporter_id === session.userId,
    assignedTechnician,
    eligibleTechnicians,
    feedback,
    dueAt: complaint.due_at,
    resolvedAt: complaint.resolved_at,
    closedAt: complaint.closed_at,
    isOverdue: isComplaintOverdue(
      complaint.due_at,
      complaint.status,
      complaint.resolved_at,
      nowMs
    ),
    createdAt: complaint.created_at,
    updatedAt: complaint.updated_at,
    attachments,
    timeline,
  };
}
