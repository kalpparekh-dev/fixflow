import { NextResponse } from "next/server";
import { sanitizeDbErrorResponse } from "@/lib/api/validation";
import { requireOrganizationMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireOrganizationMember();
  if (!auth.ok) {
    return auth.response;
  }

  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("unreadOnly") === "true";
  const rawLimit = Number(searchParams.get("limit") ?? "30");
  const rawOffset = Number(searchParams.get("offset") ?? "0");

  const limit =
    Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100
      ? rawLimit
      : 30;
  const offset =
    Number.isInteger(rawOffset) && rawOffset >= 0 && rawOffset <= 10_000
      ? rawOffset
      : 0;

  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select(
      "id, complaint_id, type, title, body, is_read, read_at, created_at",
      { count: "exact" }
    )
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("recipient_id", auth.context.userId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (unreadOnly) {
    query = query.eq("is_read", false);
  }

  const { data, count, error } = await query;
  if (error) {
    return sanitizeDbErrorResponse(error, "Unable to fetch notifications");
  }

  const { count: unreadCount, error: unreadError } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", auth.context.profile.organization_id)
    .eq("recipient_id", auth.context.userId)
    .eq("is_read", false);

  if (unreadError) {
    return sanitizeDbErrorResponse(unreadError, "Unable to count unread notifications");
  }

  return NextResponse.json({
    notifications: data ?? [],
    unreadCount: unreadCount ?? 0,
    pagination: {
      limit,
      offset,
      total: count ?? 0,
    },
  });
}
