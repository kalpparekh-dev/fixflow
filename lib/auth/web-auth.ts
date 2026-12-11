import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type UserRole = "reporter" | "technician" | "admin";

export interface AuthenticatedWebSession {
  userId: string;
  email: string;
  profile: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
    organizationId: string | null;
    departmentId: string | null;
    isActive: boolean;
  };
  organization: Pick<
    Database["public"]["Tables"]["organizations"]["Row"],
    "id" | "name" | "slug" | "org_type"
  > | null;
  departmentName: string | null;
}

export interface DashboardAuthSession extends AuthenticatedWebSession {
  profile: AuthenticatedWebSession["profile"] & {
    organizationId: string;
  };
  organization: NonNullable<AuthenticatedWebSession["organization"]>;
}

export async function getServerAuthSession(): Promise<AuthenticatedWebSession | null> {
  // Authenticated Server Components must always defer past Next.js 16 cacheComponents
  // prerendering (including prerender-runtime) before reading cookies or calling Supabase Auth.
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, organization_id, department_id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  let organization: AuthenticatedWebSession["organization"] = null;
  let departmentName: string | null = null;

  if (profile.organization_id) {
    const { data: org } = await supabase
      .from("organizations")
      .select("id, name, slug, org_type")
      .eq("id", profile.organization_id)
      .maybeSingle();
    organization = org ?? null;

    if (profile.department_id) {
      const { data: dept } = await supabase
        .from("departments")
        .select("name")
        .eq("id", profile.department_id)
        .eq("organization_id", profile.organization_id)
        .maybeSingle();
      departmentName = dept?.name ?? null;
    }
  }

  return {
    userId: user.id,
    email: user.email ?? profile.email,
    profile: {
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      role: (profile.role as UserRole) || "reporter",
      organizationId: profile.organization_id,
      departmentId: profile.department_id,
      isActive: profile.is_active,
    },
    organization,
    departmentName,
  };
}

export async function requireServerAuthSession(
  nextPath = "/onboarding"
): Promise<AuthenticatedWebSession> {
  const session = await getServerAuthSession();
  if (!session) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

export async function requireOrganizationSession(
  nextPath = "/dashboard"
): Promise<DashboardAuthSession> {
  const session = await requireServerAuthSession(nextPath);

  if (!session.profile.isActive) {
    redirect("/onboarding?deactivated=1");
  }

  if (!session.profile.organizationId || !session.organization) {
    redirect("/onboarding");
  }

  return {
    ...session,
    profile: {
      ...session.profile,
      organizationId: session.profile.organizationId,
    },
    organization: session.organization,
  };
}

export async function requireRoleDashboardSession(
  expectedRole: UserRole,
  currentPath: string
): Promise<DashboardAuthSession> {
  const session = await requireOrganizationSession(currentPath);

  if (session.profile.role !== expectedRole) {
    redirect(`/dashboard/${session.profile.role}`);
  }

  return session;
}
