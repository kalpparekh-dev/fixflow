import { NextResponse } from "next/server";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_ROLES = new Set(["admin", "reporter", "technician"]);

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_,()]/g, (ch) => `\\${ch}`);
}

export async function GET(request: Request) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const orgId = auth.context.profile.organization_id;
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const role = searchParams.get("role")?.trim() ?? "";
  const departmentId = searchParams.get("departmentId")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";

  const rawPage = Number(searchParams.get("page") ?? "1");
  const rawPageSize = Number(searchParams.get("pageSize") ?? "20");
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize >= 5 && rawPageSize <= 50
      ? rawPageSize
      : 20;

  if (role && !ALLOWED_ROLES.has(role)) {
    return NextResponse.json({ error: "Invalid role filter" }, { status: 400 });
  }
  if (
    departmentId &&
    departmentId !== "unassigned" &&
    !isValidUuid(departmentId)
  ) {
    return NextResponse.json(
      { error: "Invalid departmentId filter" },
      { status: 400 }
    );
  }
  if (status && status !== "active" && status !== "inactive") {
    return NextResponse.json(
      { error: "Invalid status filter" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("profiles")
    .select(
      "id, full_name, email, role, department_id, is_active, created_at, updated_at",
      { count: "exact" }
    )
    .eq("organization_id", orgId);

  if (role) {
    query = query.eq("role", role);
  }
  if (departmentId === "unassigned") {
    query = query.is("department_id", null);
  } else if (departmentId) {
    query = query.eq("department_id", departmentId);
  }
  if (status === "active") {
    query = query.eq("is_active", true);
  } else if (status === "inactive") {
    query = query.eq("is_active", false);
  }
  if (q) {
    const safePattern = `%${escapeLikePattern(q.slice(0, 80))}%`;
    query = query.or(
      `full_name.ilike.${safePattern},email.ilike.${safePattern}`
    );
  }

  const [membersRes, deptsRes, activeAdminCountRes] = await Promise.all([
    query
      .order("role", { ascending: true })
      .order("full_name", { ascending: true })
      .order("created_at", { ascending: true })
      .range(from, to),
    supabase
      .from("departments")
      .select("id, name, code, is_active")
      .eq("organization_id", orgId)
      .order("name", { ascending: true }),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId)
      .eq("role", "admin")
      .eq("is_active", true),
  ]);

  if (membersRes.error || deptsRes.error || activeAdminCountRes.error) {
    return sanitizeDbErrorResponse(
      membersRes.error ?? deptsRes.error ?? activeAdminCountRes.error,
      "Unable to load organization members"
    );
  }

  const deptMap = new Map(
    (deptsRes.data ?? []).map((d) => [
      d.id,
      { id: d.id, name: d.name, code: d.code, isActive: d.is_active },
    ])
  );

  const total = membersRes.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return NextResponse.json({
    members: (membersRes.data ?? []).map((m) => ({
      id: m.id,
      fullName: m.full_name?.trim() || m.email,
      email: m.email,
      role: m.role,
      departmentId: m.department_id,
      departmentName: m.department_id
        ? (deptMap.get(m.department_id)?.name ?? null)
        : null,
      isActive: m.is_active,
      createdAt: m.created_at,
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
    activeAdminCount: activeAdminCountRes.count ?? 0,
    departments: (deptsRes.data ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      isActive: d.is_active,
    })),
  });
}
