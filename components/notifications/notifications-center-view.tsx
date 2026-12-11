"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import {
  formatCategoryLabel,
  formatShortDateTime,
} from "@/components/dashboard/formatters";
import { createClient } from "@/lib/supabase/client";

export interface NotificationFeedRow {
  id: string;
  complaintId: string | null;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface NotificationsCenterViewProps {
  userId: string;
  organizationId: string;
  initialItems: NotificationFeedRow[];
  initialUnreadCount: number;
  initialTotalCount: number;
}

const TYPE_LABELS: Record<string, string> = {
  complaint_submitted: "Submitted",
  new_complaint: "New Complaint",
  assignment: "Assigned",
  assignment_reassigned: "Reassigned",
  assignment_cancelled: "Unassigned",
  status_change: "Status Update",
  awaiting_confirmation: "Verification Needed",
  complaint_reopened: "Reopened",
  complaint_overdue: "SLA Overdue",
};

export function NotificationsCenterView({
  userId,
  organizationId,
  initialItems,
  initialUnreadCount,
  initialTotalCount,
}: NotificationsCenterViewProps) {
  const router = useRouter();
  const [items, setItems] = useState<NotificationFeedRow[]>(initialItems);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (mode: "all" | "unread", offset = 0, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await fetch(
          `/api/notifications?unreadOnly=${mode === "unread" ? "true" : "false"}&limit=30&offset=${offset}`
        );
        const payload = (await res.json()) as {
          notifications?: Array<{
            id: string;
            complaint_id: string | null;
            type: string;
            title: string;
            body: string;
            is_read: boolean;
            read_at: string | null;
            created_at: string;
          }>;
          unreadCount?: number;
          pagination?: { total: number };
          error?: string;
        };

        if (!res.ok || !payload.notifications) {
          setError(payload.error ?? "Unable to load notifications.");
          return;
        }

        const mapped: NotificationFeedRow[] = payload.notifications.map((n) => ({
          id: n.id,
          complaintId: n.complaint_id,
          type: n.type,
          title: n.title,
          body: n.body,
          isRead: n.is_read,
          readAt: n.read_at,
          createdAt: n.created_at,
        }));

        setItems((prev) => {
          if (!append) return mapped;
          const existing = new Set(prev.map((p) => p.id));
          return [...prev, ...mapped.filter((m) => !existing.has(m.id))];
        });
        setUnreadCount(payload.unreadCount ?? 0);
        setTotalCount(payload.pagination?.total ?? mapped.length);
      } catch {
        setError("Network error while loading notifications.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications-center:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            organization_id?: string;
            complaint_id?: string | null;
            type?: string;
            title?: string;
            body?: string;
            is_read?: boolean;
            read_at?: string | null;
            created_at?: string;
          };
          if (
            !row.id ||
            (row.organization_id && row.organization_id !== organizationId)
          ) {
            return;
          }

          const mapped: NotificationFeedRow = {
            id: row.id,
            complaintId: row.complaint_id ?? null,
            type: row.type ?? "status_change",
            title: row.title ?? "Notification",
            body: row.body ?? "",
            isRead: Boolean(row.is_read),
            readAt: row.read_at ?? null,
            createdAt: row.created_at ?? new Date().toISOString(),
          };

          setItems((prev) => {
            if (prev.some((p) => p.id === mapped.id)) return prev;
            if (!mapped.isRead) setUnreadCount((c) => c + 1);
            if (filterMode === "unread" && mapped.isRead) return prev;
            setTotalCount((t) => t + 1);
            return [mapped, ...prev];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const nextRow = payload.new as {
            id?: string;
            is_read?: boolean;
            read_at?: string | null;
          };
          const prevRow = payload.old as { is_read?: boolean };
          if (!nextRow.id) return;

          setItems((prev) =>
            prev
              .map((item) =>
                item.id === nextRow.id
                  ? {
                      ...item,
                      isRead: Boolean(nextRow.is_read),
                      readAt: nextRow.read_at ?? null,
                    }
                  : item
              )
              .filter((item) => !(filterMode === "unread" && item.isRead))
          );

          if (prevRow && prevRow.is_read === false && nextRow.is_read === true) {
            setUnreadCount((c) => Math.max(0, c - 1));
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, organizationId, filterMode]);

  async function handleFilterSwitch(mode: "all" | "unread") {
    setFilterMode(mode);
    await loadNotifications(mode, 0, false);
  }

  async function handleMarkRead(id: string) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(errPayload.error ?? "Unable to mark notification as read.");
        return;
      }

      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target && !target.isRead) {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
        const updated = prev.map((i) =>
          i.id === id
            ? { ...i, isRead: true, readAt: new Date().toISOString() }
            : i
        );
        return filterMode === "unread"
          ? updated.filter((i) => !i.isRead)
          : updated;
      });
      router.refresh();
    } catch {
      setError("Network error while marking notification read.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError(null);
    try {
      const res = await fetch("/api/notifications/read-all", {
        method: "PATCH",
      });
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(
          errPayload.error ?? "Unable to mark all notifications as read."
        );
        return;
      }

      setUnreadCount(0);
      setItems((prev) =>
        filterMode === "unread"
          ? []
          : prev.map((i) => ({
              ...i,
              isRead: true,
              readAt: i.readAt ?? new Date().toISOString(),
            }))
      );
      router.refresh();
    } catch {
      setError("Network error while marking all notifications read.");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-light-grey bg-white p-5 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)] sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleFilterSwitch("all")}
            aria-pressed={filterMode === "all"}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
              filterMode === "all"
                ? "border-charcoal bg-charcoal text-white"
                : "border-light-grey bg-ivory text-charcoal hover:border-sage"
            }`}
          >
            All Notifications
          </button>
          <button
            type="button"
            onClick={() => void handleFilterSwitch("unread")}
            aria-pressed={filterMode === "unread"}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
              filterMode === "unread"
                ? "border-charcoal bg-charcoal text-white"
                : "border-light-grey bg-ivory text-charcoal hover:border-sage"
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markingAll}
              className="rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:opacity-50"
            >
              {markingAll ? "Marking all read..." : "Mark all as read"}
            </button>
          )}
          <Link
            href="/dashboard/notifications/preferences"
            className="rounded-full bg-charcoal px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-charcoal/90"
          >
            Email Preferences
          </Link>
        </div>
      </div>

      {error && <AuthAlert variant="error" message={error} />}

      <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-2xl border border-light-grey bg-ivory/70"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-6 py-12 text-center">
            <p className="text-sm font-semibold text-charcoal">
              {filterMode === "unread"
                ? "You are all caught up"
                : "No notifications yet"}
            </p>
            <p className="mt-1.5 text-xs text-charcoal-muted">
              {filterMode === "unread"
                ? "You have no unread notifications right now."
                : "Complaint submissions, assignments, status changes, and SLA alerts will appear here in real time."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <ul className="space-y-3">
              {items.map((item) => {
                const badgeLabel =
                  TYPE_LABELS[item.type] ?? formatCategoryLabel(item.type);
                return (
                  <li
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      item.isRead
                        ? "border-light-grey bg-ivory/45"
                        : "border-sage/70 bg-pale-mint/35"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span
                              className="h-2 w-2 rounded-full bg-sage-deep"
                              aria-label="Unread"
                            />
                          )}
                          <span className="rounded-full border border-light-grey bg-white px-2.5 py-0.5 text-[11px] font-medium text-charcoal-muted">
                            {badgeLabel}
                          </span>
                          <span className="font-mono text-[11px] text-charcoal-subtle">
                            {formatShortDateTime(item.createdAt)}
                          </span>
                        </div>

                        {item.complaintId ? (
                          <Link
                            href={`/dashboard/complaints/${item.complaintId}`}
                            onClick={() => {
                              if (!item.isRead) {
                                void handleMarkRead(item.id);
                              }
                            }}
                            className="block text-sm font-semibold text-charcoal hover:underline"
                          >
                            {item.title}
                          </Link>
                        ) : (
                          <p className="text-sm font-semibold text-charcoal">
                            {item.title}
                          </p>
                        )}

                        <p className="text-xs leading-relaxed text-charcoal-muted">
                          {item.body}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {item.complaintId && (
                          <Link
                            href={`/dashboard/complaints/${item.complaintId}`}
                            onClick={() => {
                              if (!item.isRead) {
                                void handleMarkRead(item.id);
                              }
                            }}
                            className="rounded-full border border-light-grey bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
                          >
                            Open Ticket
                          </Link>
                        )}
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(item.id)}
                            disabled={busyId === item.id}
                            className="rounded-full border border-sage/70 bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal transition-colors hover:bg-pale-mint/50 disabled:opacity-50"
                          >
                            {busyId === item.id ? "Saving..." : "Mark Read"}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {items.length < totalCount && (
              <div className="pt-3 text-center">
                <button
                  type="button"
                  onClick={() =>
                    void loadNotifications(filterMode, items.length, true)
                  }
                  disabled={loadingMore}
                  className="inline-flex items-center rounded-full border border-light-grey bg-ivory px-5 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream disabled:opacity-50"
                >
                  {loadingMore ? "Loading more..." : "Load More Notifications"}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
