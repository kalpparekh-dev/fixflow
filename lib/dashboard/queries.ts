import { parseAdminAnalyticsRpcPayload } from "@/lib/analytics/admin-analytics";
import { createClient } from "@/lib/supabase/server";

export interface NotificationPreviewItem {
  id: string;
  complaintId: string | null;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsPreviewResult {
  items: NotificationPreviewItem[];
  unreadCount: number;
  error: string | null;
}

export interface DistributionRow {
  key: string;
  label: string;
  count: number;
}

export interface DepartmentSummaryRow {
  id: string;
  name: string;
  code: string | null;
  slaHours: number;
  total: number;
  active: number;
  resolved: number;
}

export interface TechnicianWorkloadRow {
  id: string;
  name: string;
  departmentName: string | null;
  pendingAcceptance: number;
  inProgress: number;
  completed: number;
}

export interface AdminRecentComplaintRow {
  id: string;
  ticketCode: string;
  title: string;
  category: string;
  priority: string;
  status: string;
  departmentName: string | null;
  locationLabel: string | null;
  dueAt: string | null;
  isOverdue: boolean;
  createdAt: string;
}

export interface AdminDashboardData {
  summary: {
    total: number;
    open: number;
    inProgress: number;
    resolved: number;
    overdue: number;
    avgResolutionHours: number | null;
  };
  statusDistribution: DistributionRow[];
  priorityDistribution: DistributionRow[];
  departmentSummary: DepartmentSummaryRow[];
  technicianWorkload: TechnicianWorkloadRow[];
  recentComplaints: AdminRecentComplaintRow[];
  error: string | null;
}

export interface ReporterComplaintRow {
  id: string;
  ticketCode: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  locationLabel: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReporterDashboardData {
  summary: {
    total: number;
    pending: number;
    inProgress: number;
    resolved: number;
  };
  recentComplaints: ReporterComplaintRow[];
  error: string | null;
}

export interface TechnicianTaskRow {
  assignmentId: string;
  complaintId: string;
  ticketCode: string;
  title: string;
  priority: string;
  locationLabel: string | null;
  assignedAt: string;
  dueAt: string | null;
  isOverdue: boolean;
  assignmentStatus: string;
  complaintStatus: string;
  notes: string | null;
}

export interface TechnicianDashboardData {
  summary: {
    totalAssigned: number;
    pendingAcceptance: number;
    acceptedOrInProgress: number;
    resolved: number;
  };
  tasks: TechnicianTaskRow[];
  error: string | null;
}

function formatLocationLabel(
  location:
    | {
        name: string;
        building: string | null;
        floor: string | null;
        room_code: string | null;
      }
    | undefined
): string | null {
  if (!location) return null;
  const parts = [location.building, location.room_code || location.name].filter(
    Boolean
  );
  return parts.length > 0 ? parts.join(" · ") : location.name;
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

export async function getUserNotificationsPreview(
  userId: string,
  organizationId: string
): Promise<NotificationsPreviewResult> {
  const supabase = await createClient();

  const [listRes, countRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, complaint_id, type, title, body, is_read, created_at")
      .eq("organization_id", organizationId)
      .eq("recipient_id", userId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("recipient_id", userId)
      .eq("is_read", false),
  ]);

  if (listRes.error || countRes.error) {
    return {
      items: [],
      unreadCount: 0,
      error: "Unable to load notifications right now.",
    };
  }

  return {
    items: (listRes.data ?? []).map((n) => ({
      id: n.id,
      complaintId: n.complaint_id,
      type: n.type,
      title: n.title,
      body: n.body,
      isRead: n.is_read,
      createdAt: n.created_at,
    })),
    unreadCount: countRes.count ?? 0,
    error: null,
  };
}

export async function getAdminDashboardData(
  organizationId: string
): Promise<AdminDashboardData> {
  const supabase = await createClient();
  const nowMs = Date.now();

  const [
    metricsRes,
    analyticsRes,
    recentComplaintsRes,
    departmentsRes,
    locationsRes,
  ] = await Promise.all([
    supabase
      .from("organization_complaint_metrics")
      .select("*")
      .eq("organization_id", organizationId)
      .maybeSingle(),
    supabase.rpc("get_admin_complaint_analytics", {
      p_granularity: "month",
    }),
    supabase
      .from("complaints")
      .select(
        "id, ticket_code, title, category, priority, status, department_id, location_id, due_at, resolved_at, created_at"
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase
      .from("departments")
      .select("id, name, code, sla_hours, is_active")
      .eq("organization_id", organizationId)
      .order("name", { ascending: true }),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", organizationId),
  ]);

  if (
    metricsRes.error ||
    analyticsRes.error ||
    recentComplaintsRes.error ||
    departmentsRes.error ||
    locationsRes.error
  ) {
    return {
      summary: {
        total: 0,
        open: 0,
        inProgress: 0,
        resolved: 0,
        overdue: 0,
        avgResolutionHours: null,
      },
      statusDistribution: [],
      priorityDistribution: [],
      departmentSummary: [],
      technicianWorkload: [],
      recentComplaints: [],
      error: "Unable to load organization dashboard metrics from Supabase.",
    };
  }

  const analytics = parseAdminAnalyticsRpcPayload(analyticsRes.data);
  const recentComplaintsRows = recentComplaintsRes.data ?? [];
  const departments = departmentsRes.data ?? [];
  const locations = locationsRes.data ?? [];

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const locMap = new Map(locations.map((l) => [l.id, l]));

  const ov = analytics.overview;
  const openCount = ov.open + ov.reopened;
  const inProgressCount =
    ov.assigned + ov.inProgress + ov.awaitingConfirmation;
  const resolvedCount = ov.resolved + ov.closed;

  const metrics = metricsRes.data;

  const priorityLabels: Record<string, string> = {
    urgent: "Urgent",
    high: "High",
    medium: "Medium",
    low: "Low",
  };

  const departmentSummary: DepartmentSummaryRow[] = analytics.departments.map(
    (dept) => ({
      id: dept.departmentId,
      name: dept.name,
      code: dept.code,
      slaHours: dept.slaHours ?? 24,
      total: dept.total,
      active: dept.open,
      resolved: dept.resolved,
    })
  );

  const technicianWorkload: TechnicianWorkloadRow[] = analytics.technicians.map(
    (tech) => ({
      id: tech.technicianId,
      name: tech.name,
      departmentName: tech.departmentName,
      pendingAcceptance: tech.pendingAssignments,
      inProgress: tech.acceptedAssignments,
      completed: tech.completedAssignments,
    })
  );

  const recentComplaints: AdminRecentComplaintRow[] = recentComplaintsRows.map(
    (c) => {
      const dept = c.department_id ? deptMap.get(c.department_id) : undefined;
      const loc = c.location_id ? locMap.get(c.location_id) : undefined;
      return {
        id: c.id,
        ticketCode: c.ticket_code,
        title: c.title,
        category: c.category,
        priority: c.priority,
        status: c.status,
        departmentName: dept?.name ?? null,
        locationLabel: formatLocationLabel(loc),
        dueAt: c.due_at,
        isOverdue: isComplaintOverdue(c.due_at, c.status, c.resolved_at, nowMs),
        createdAt: c.created_at,
      };
    }
  );

  return {
    summary: {
      total: metrics?.total_complaints ?? ov.total,
      open: openCount,
      inProgress: inProgressCount,
      resolved: metrics?.resolved_complaints ?? resolvedCount,
      overdue: ov.overdue,
      avgResolutionHours:
        metrics?.avg_resolution_hours ?? analytics.resolution.avgResolutionHours,
    },
    statusDistribution: [
      { key: "open", label: "Open", count: ov.open },
      { key: "assigned", label: "Assigned", count: ov.assigned },
      { key: "in_progress", label: "In Progress", count: ov.inProgress },
      {
        key: "awaiting_confirmation",
        label: "Awaiting Confirmation",
        count: ov.awaitingConfirmation,
      },
      { key: "resolved", label: "Resolved", count: ov.resolved },
      { key: "closed", label: "Closed", count: ov.closed },
      { key: "reopened", label: "Reopened", count: ov.reopened },
    ],
    priorityDistribution: analytics.priorities.map((row) => ({
      key: row.priority,
      label: priorityLabels[row.priority] ?? row.priority,
      count: row.total,
    })),
    departmentSummary,
    technicianWorkload,
    recentComplaints,
    error: null,
  };
}

export async function getReporterDashboardData(
  userId: string,
  organizationId: string
): Promise<ReporterDashboardData> {
  const supabase = await createClient();

  const [complaintsRes, locationsRes] = await Promise.all([
    supabase
      .from("complaints")
      .select(
        "id, ticket_code, title, description, category, priority, status, location_id, created_at, updated_at"
      )
      .eq("organization_id", organizationId)
      .eq("reporter_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", organizationId),
  ]);

  if (complaintsRes.error || locationsRes.error) {
    return {
      summary: { total: 0, pending: 0, inProgress: 0, resolved: 0 },
      recentComplaints: [],
      error: "Unable to load your complaints from Supabase.",
    };
  }

  const complaints = complaintsRes.data ?? [];
  const locMap = new Map((locationsRes.data ?? []).map((l) => [l.id, l]));

  let pending = 0;
  let inProgress = 0;
  let resolved = 0;

  for (const c of complaints) {
    if (c.status === "open" || c.status === "assigned" || c.status === "reopened") {
      pending += 1;
    } else if (
      c.status === "in_progress" ||
      c.status === "awaiting_confirmation"
    ) {
      inProgress += 1;
    } else if (c.status === "resolved" || c.status === "closed") {
      resolved += 1;
    }
  }

  return {
    summary: {
      total: complaints.length,
      pending,
      inProgress,
      resolved,
    },
    recentComplaints: complaints.slice(0, 12).map((c) => ({
      id: c.id,
      ticketCode: c.ticket_code,
      title: c.title,
      description: c.description,
      category: c.category,
      priority: c.priority,
      status: c.status,
      locationLabel: formatLocationLabel(
        c.location_id ? locMap.get(c.location_id) : undefined
      ),
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    })),
    error: null,
  };
}

export async function getTechnicianDashboardData(
  userId: string,
  organizationId: string
): Promise<TechnicianDashboardData> {
  const supabase = await createClient();
  const nowMs = Date.now();

  const [assignmentsRes, complaintsRes, locationsRes] = await Promise.all([
    supabase
      .from("assignments")
      .select(
        "id, complaint_id, status, is_active, notes, created_at, accepted_at, completed_at"
      )
      .eq("organization_id", organizationId)
      .eq("technician_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("complaints")
      .select(
        "id, ticket_code, title, priority, status, location_id, due_at, resolved_at"
      )
      .eq("organization_id", organizationId),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", organizationId),
  ]);

  if (assignmentsRes.error || complaintsRes.error || locationsRes.error) {
    return {
      summary: {
        totalAssigned: 0,
        pendingAcceptance: 0,
        acceptedOrInProgress: 0,
        resolved: 0,
      },
      tasks: [],
      error: "Unable to load your assigned tasks from Supabase.",
    };
  }

  const assignments = assignmentsRes.data ?? [];
  const complaintMap = new Map(
    (complaintsRes.data ?? []).map((c) => [c.id, c])
  );
  const locMap = new Map((locationsRes.data ?? []).map((l) => [l.id, l]));

  const activeAssignments = assignments.filter((a) => a.is_active);
  let pendingAcceptance = 0;
  let acceptedOrInProgress = 0;
  let resolved = 0;

  for (const a of activeAssignments) {
    if (a.status === "pending") {
      pendingAcceptance += 1;
    } else if (a.status === "accepted" || a.status === "in_progress") {
      acceptedOrInProgress += 1;
    } else if (a.status === "completed") {
      resolved += 1;
    }
  }

  // Also include historically completed assignments if not already counted
  for (const a of assignments) {
    if (!a.is_active && a.status === "completed") {
      resolved += 1;
    }
  }

  const tasks: TechnicianTaskRow[] = [];
  for (const a of activeAssignments) {
    const complaint = complaintMap.get(a.complaint_id);
    if (!complaint) continue;

    const loc = complaint.location_id
      ? locMap.get(complaint.location_id)
      : undefined;

    tasks.push({
      assignmentId: a.id,
      complaintId: complaint.id,
      ticketCode: complaint.ticket_code,
      title: complaint.title,
      priority: complaint.priority,
      locationLabel: formatLocationLabel(loc),
      assignedAt: a.created_at,
      dueAt: complaint.due_at,
      isOverdue: isComplaintOverdue(
        complaint.due_at,
        complaint.status,
        complaint.resolved_at,
        nowMs
      ),
      assignmentStatus: a.status,
      complaintStatus: complaint.status,
      notes: a.notes,
    });
  }

  return {
    summary: {
      totalAssigned: activeAssignments.length,
      pendingAcceptance,
      acceptedOrInProgress,
      resolved,
    },
    tasks,
    error: null,
  };
}

export async function getTechnicianTaskPreview(
  assignmentId: string,
  userId: string,
  organizationId: string
): Promise<TechnicianTaskRow | null> {
  const supabase = await createClient();
  const nowMs = Date.now();

  const { data: assignment, error: assignError } = await supabase
    .from("assignments")
    .select("id, complaint_id, status, is_active, notes, created_at")
    .eq("id", assignmentId)
    .eq("technician_id", userId)
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .maybeSingle();

  if (assignError || !assignment) {
    return null;
  }

  const { data: complaint, error: complaintError } = await supabase
    .from("complaints")
    .select("id, ticket_code, title, priority, status, location_id, due_at, resolved_at")
    .eq("id", assignment.complaint_id)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (complaintError || !complaint) {
    return null;
  }

  let locationLabel: string | null = null;
  if (complaint.location_id) {
    const { data: loc } = await supabase
      .from("locations")
      .select("name, building, floor, room_code")
      .eq("id", complaint.location_id)
      .eq("organization_id", organizationId)
      .maybeSingle();
    locationLabel = formatLocationLabel(loc ?? undefined);
  }

  return {
    assignmentId: assignment.id,
    complaintId: complaint.id,
    ticketCode: complaint.ticket_code,
    title: complaint.title,
    priority: complaint.priority,
    locationLabel,
    assignedAt: assignment.created_at,
    dueAt: complaint.due_at,
    isOverdue: isComplaintOverdue(
      complaint.due_at,
      complaint.status,
      complaint.resolved_at,
      nowMs
    ),
    assignmentStatus: assignment.status,
    complaintStatus: complaint.status,
    notes: assignment.notes,
  };
}
