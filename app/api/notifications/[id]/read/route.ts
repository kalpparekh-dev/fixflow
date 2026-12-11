import { NextResponse } from "next/server";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "Invalid notification id" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("id", id.trim())
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("recipient_id", auth.context.userId)
    .select("id, is_read, read_at")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to mark notification as read");
  }
  if (!data) {
    return NextResponse.json(
      { error: "Notification not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ notification: data });
}
