import { NextResponse } from "next/server";
import { sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function PATCH() {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("recipient_id", auth.context.userId)
    .eq("is_read", false)
    .select("id");

  if (error) {
    return sanitizeDbErrorResponse(
      error,
      "Unable to mark notifications as read"
    );
  }

  return NextResponse.json({
    updatedCount: data?.length ?? 0,
  });
}
