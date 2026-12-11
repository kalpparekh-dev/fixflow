import { NextResponse } from "next/server";
import { isValidUuid, sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOrganizationMember(["admin"]);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      { error: "Invalid invitation id" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_invites")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id.trim())
    .eq("organization_id", auth.context.profile.organization_id)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .select("id, email, revoked_at")
    .maybeSingle();

  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to revoke invitation");
  }

  if (!data) {
    return NextResponse.json(
      { error: "Pending invitation not found" },
      { status: 404 }
    );
  }

  return NextResponse.json({ invite: data });
}
