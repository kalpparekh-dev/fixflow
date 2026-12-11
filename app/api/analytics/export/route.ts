import { type NextRequest, NextResponse } from "next/server";
import {
  escapeCsvCell,
  resolveAnalyticsDateFilter,
} from "@/lib/analytics/admin-analytics";
import {
  isValidUuid,
  VALID_COMPLAINT_CATEGORIES,
  VALID_COMPLAINT_STATUSES,
  VALID_PRIORITIES,
} from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const EXPORT_BATCH_SIZE = 1000;
const MAX_EXPORT_ROWS = 25000;

const CSV_HEADERS = [
  "Ticket Code",
  "Title",
  "Category",
  "Priority",
  "Status",
  "Department",
  "Location",
  "Assigned Technician",
  "Created At (UTC)",
  "Due At (UTC)",
  "Resolved At (UTC)",
  "Closed At (UTC)",
  "Resolution Hours",
  "Overdue",
  "Feedback Rating",
  "Resolution Confirmed",
];

function formatLocationCsv(
  loc:
    | {
        name: string;
        building: string | null;
        floor: string | null;
        room_code: string | null;
      }
    | undefined
): string {
  if (!loc) return "No location tagged";
  const parts = [
    loc.building,
    loc.floor ? `Floor ${loc.floor}` : null,
    loc.room_code || loc.name,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : loc.name;
}

export async function GET(request: NextRequest) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const orgId = auth.context.profile.organization_id;
  const searchParams = request.nextUrl.searchParams;

  const filter = resolveAnalyticsDateFilter({
    range: searchParams.get("range"),
    from: searchParams.get("from"),
    to: searchParams.get("to"),
    granularity: searchParams.get("granularity"),
  });

  if (searchParams.get("range") === "custom" && filter.validationError) {
    return NextResponse.json(
      { error: filter.validationError },
      { status: 400 }
    );
  }

  const rawStatus = searchParams.get("status")?.trim() ?? "";
  const rawPriority = searchParams.get("priority")?.trim() ?? "";
  const rawCategory = searchParams.get("category")?.trim() ?? "";
  const rawDepartmentId = searchParams.get("departmentId")?.trim() ?? "";

  if (rawStatus && !VALID_COMPLAINT_STATUSES.has(rawStatus)) {
    return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
  }
  if (rawPriority && !VALID_PRIORITIES.has(rawPriority)) {
    return NextResponse.json(
      { error: "Invalid priority filter" },
      { status: 400 }
    );
  }
  if (rawCategory && !VALID_COMPLAINT_CATEGORIES.has(rawCategory)) {
    return NextResponse.json(
      { error: "Invalid category filter" },
      { status: 400 }
    );
  }
  if (
    rawDepartmentId &&
    rawDepartmentId !== "unassigned" &&
    !isValidUuid(rawDepartmentId)
  ) {
    return NextResponse.json(
      { error: "Invalid departmentId filter" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const [departmentsRes, locationsRes, techsRes] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name")
      .eq("organization_id", orgId),
    supabase
      .from("locations")
      .select("id, name, building, floor, room_code")
      .eq("organization_id", orgId),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("organization_id", orgId)
      .eq("role", "technician"),
  ]);

  if (departmentsRes.error || locationsRes.error || techsRes.error) {
    return NextResponse.json(
      { error: "Unable to load organization reference metadata for export" },
      { status: 500 }
    );
  }

  const deptMap = new Map(
    (departmentsRes.data ?? []).map((d) => [d.id, d.name])
  );
  const locMap = new Map(
    (locationsRes.data ?? []).map((l) => [l.id, formatLocationCsv(l)])
  );
  const techMap = new Map(
    (techsRes.data ?? []).map((t) => [t.id, t.full_name?.trim() || t.email])
  );

  const nowMs = Date.now();
  const encoder = new TextEncoder();
  const todaySlug = new Date().toISOString().slice(0, 10);
  const fileName = `fixflow-complaints-report-${filter.fromDate ?? "all"}-to-${filter.toDate ?? todaySlug}.csv`;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        controller.enqueue(
          encoder.encode(`${CSV_HEADERS.map(escapeCsvCell).join(",")}\r\n`)
        );

        let offset = 0;
        while (offset < MAX_EXPORT_ROWS) {
          let query = supabase
            .from("complaints")
            .select(
              "id, ticket_code, title, category, priority, status, department_id, location_id, due_at, resolved_at, closed_at, created_at"
            )
            .eq("organization_id", orgId);

          if (filter.startAt) {
            query = query.gte("created_at", filter.startAt);
          }
          if (filter.endExclusive) {
            query = query.lt("created_at", filter.endExclusive);
          }
          if (rawStatus) {
            query = query.eq("status", rawStatus);
          }
          if (rawPriority) {
            query = query.eq("priority", rawPriority);
          }
          if (rawCategory) {
            query = query.eq("category", rawCategory);
          }
          if (rawDepartmentId === "unassigned") {
            query = query.is("department_id", null);
          } else if (rawDepartmentId) {
            query = query.eq("department_id", rawDepartmentId);
          }

          const { data: rows, error: batchError } = await query
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .range(offset, offset + EXPORT_BATCH_SIZE - 1);

          if (batchError) {
            controller.error(new Error("Failed to export complaints batch"));
            return;
          }

          const batch = rows ?? [];
          if (batch.length === 0) {
            break;
          }

          const complaintIds = batch.map((r) => r.id);

          const [assignmentsRes, feedbackRes] = await Promise.all([
            supabase
              .from("assignments")
              .select("complaint_id, technician_id")
              .eq("organization_id", orgId)
              .eq("is_active", true)
              .in("complaint_id", complaintIds),
            supabase
              .from("feedback")
              .select("complaint_id, rating, resolved_confirmed")
              .eq("organization_id", orgId)
              .in("complaint_id", complaintIds),
          ]);

          const activeTechByComplaint = new Map<string, string>();
          for (const a of assignmentsRes.data ?? []) {
            activeTechByComplaint.set(
              a.complaint_id,
              techMap.get(a.technician_id) ?? "Assigned Technician"
            );
          }

          const feedbackByComplaint = new Map<
            string,
            { rating: number; resolvedConfirmed: boolean }
          >();
          for (const f of feedbackRes.data ?? []) {
            feedbackByComplaint.set(f.complaint_id, {
              rating: f.rating,
              resolvedConfirmed: f.resolved_confirmed,
            });
          }

          const lines: string[] = [];
          for (const c of batch) {
            const isOverdue =
              Boolean(c.due_at) &&
              !c.resolved_at &&
              c.status !== "resolved" &&
              c.status !== "closed" &&
              new Date(c.due_at!).getTime() < nowMs;

            let resolutionHours = "";
            if (c.resolved_at) {
              const diffMs =
                new Date(c.resolved_at).getTime() -
                new Date(c.created_at).getTime();
              if (Number.isFinite(diffMs) && diffMs >= 0) {
                resolutionHours = (diffMs / 3_600_000).toFixed(2);
              }
            }

            const fb = feedbackByComplaint.get(c.id);

            const cells = [
              c.ticket_code,
              c.title,
              c.category,
              c.priority,
              c.status,
              c.department_id
                ? (deptMap.get(c.department_id) ?? "Department")
                : "Unassigned",
              c.location_id
                ? (locMap.get(c.location_id) ?? "No location tagged")
                : "No location tagged",
              activeTechByComplaint.get(c.id) ?? "Unassigned",
              c.created_at,
              c.due_at ?? "",
              c.resolved_at ?? "",
              c.closed_at ?? "",
              resolutionHours,
              isOverdue ? "Yes" : "No",
              fb ? fb.rating : "",
              fb
                ? fb.resolvedConfirmed
                  ? "Confirmed"
                  : "Unresolved"
                : "",
            ];

            lines.push(cells.map(escapeCsvCell).join(","));
          }

          controller.enqueue(encoder.encode(`${lines.join("\r\n")}\r\n`));

          if (batch.length < EXPORT_BATCH_SIZE) {
            break;
          }
          offset += EXPORT_BATCH_SIZE;
        }

        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
