import { createClient } from "@supabase/supabase-js";
import { getPublicSupabaseEnv, getServerSupabaseSecretKey } from "@/lib/env";
import type { Database } from "@/types/database";

/**
 * Privileged server-only Supabase client (bypasses RLS).
 * Import only in validated server Route Handlers or Server Actions.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient() cannot be used in browser code.");
  }

  const { url } = getPublicSupabaseEnv();
  const secretKey = getServerSupabaseSecretKey();

  return createClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
