import { NextResponse } from "next/server";
import { createClient, getRequestAuthSource } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type UserRole = "reporter" | "technician" | "admin";
export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export interface AuthenticatedContext {
  userId: string;
  email: string | null;
  profile: ProfileRow;
}

export async function getAuthenticatedContext(): Promise<
  | { ok: true; context: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const authSource = await getRequestAuthSource();
  if (authSource.kind === "invalid") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid authorization header" },
        { status: 401 }
      ),
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } =
    authSource.kind === "bearer"
      ? await supabase.auth.getUser(authSource.token)
      : await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "User profile not found" },
        { status: 403 }
      ),
    };
  }

  if (!profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Account is deactivated" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    context: {
      userId: user.id,
      email: user.email ?? null,
      profile,
    },
  };
}

export async function requireOrganizationMember(
  allowedRoles?: UserRole[]
): Promise<
  | {
      ok: true;
      context: AuthenticatedContext & {
        profile: ProfileRow & { organization_id: string };
      };
    }
  | { ok: false; response: NextResponse }
> {
  const auth = await getAuthenticatedContext();
  if (!auth.ok) {
    return auth;
  }

  const { profile } = auth.context;

  if (!profile.organization_id) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Organization onboarding required" },
        { status: 403 }
      ),
    };
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(profile.role as UserRole)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Forbidden for current role" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    context: {
      ...auth.context,
      profile: {
        ...profile,
        organization_id: profile.organization_id,
      },
    },
  };
}
