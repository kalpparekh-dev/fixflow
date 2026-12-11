"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { formatShortDateTime } from "@/components/dashboard/formatters";
import { RoleBadge } from "@/components/dashboard/status-badge";
import { CloseIcon, FixFlowMark, MenuIcon } from "@/components/icons";
import type { DashboardAuthSession } from "@/lib/auth/web-auth";
import type {
  NotificationPreviewItem,
  NotificationsPreviewResult,
} from "@/lib/dashboard/queries";
import { createClient } from "@/lib/supabase/client";

interface DashboardShellProps {
  session: DashboardAuthSession;
  pageTitle: string;
  pageSubtitle: string;
  notifications: NotificationsPreviewResult;
  children: ReactNode;
}

function BellIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M6.5 16.5H17.5L16.2 14.3C15.9 13.8 15.75 13.2 15.75 12.6V10C15.75 7.92893 14.0711 6.25 12 6.25C9.92893 6.25 8.25 7.92893 8.25 10V12.6C8.25 13.2 8.1 13.8 7.8 14.3L6.5 16.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M10.2 18.5C10.55 19.25 11.22 19.75 12 19.75C12.78 19.75 13.45 19.25 13.8 18.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChevronDownIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className={className}>
      <path
        d="M6 8L10 12L14 8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DashboardShell({
  session,
  pageTitle,
  pageSubtitle,
  notifications,
  children,
}: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [rtItems, setRtItems] = useState<NotificationPreviewItem[]>([]);
  const [localReadIds, setLocalReadIds] = useState<Record<string, true>>({});
  const [markedAllReadCutoffMs, setMarkedAllReadCutoffMs] = useState<
    number | null
  >(null);
  const [markingNotifications, setMarkingNotifications] = useState(false);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(
    null
  );
  const [notificationActionError, setNotificationActionError] = useState<
    string | null
  >(null);

  const serverItemMap = new Map(
    notifications.items.map((item) => [item.id, item])
  );

  const mergedNotifications: NotificationPreviewItem[] = [];
  const seenIds = new Set<string>();
  for (const item of [...rtItems, ...notifications.items]) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    const createdMs = new Date(item.createdAt).getTime();
    const isRead =
      item.isRead ||
      Boolean(localReadIds[item.id]) ||
      (markedAllReadCutoffMs !== null &&
        Number.isFinite(createdMs) &&
        createdMs <= markedAllReadCutoffMs);
    mergedNotifications.push({ ...item, isRead });
  }
  mergedNotifications.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const liveItems = mergedNotifications.slice(0, 8);

  const serverClearedByMarkAll =
    markedAllReadCutoffMs !== null &&
    notifications.items.every((item) => {
      const ms = new Date(item.createdAt).getTime();
      return Number.isFinite(ms) && ms <= markedAllReadCutoffMs;
    });

  const locallyReadServerCount = notifications.items.filter(
    (item) => !item.isRead && Boolean(localReadIds[item.id])
  ).length;

  const extraRealtimeUnread = rtItems.filter((item) => {
    if (serverItemMap.has(item.id)) return false;
    const ms = new Date(item.createdAt).getTime();
    const readViaCutoff =
      markedAllReadCutoffMs !== null &&
      Number.isFinite(ms) &&
      ms <= markedAllReadCutoffMs;
    return !item.isRead && !localReadIds[item.id] && !readViaCutoff;
  }).length;

  const liveUnreadCount =
    (serverClearedByMarkAll
      ? 0
      : Math.max(0, notifications.unreadCount - locallyReadServerCount)) +
    extraRealtimeUnread;

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`notifications:${session.userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${session.userId}`,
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
            created_at?: string;
          };
          if (
            !row.id ||
            (row.organization_id &&
              row.organization_id !== session.profile.organizationId)
          ) {
            return;
          }

          const mapped: NotificationPreviewItem = {
            id: row.id,
            complaintId: row.complaint_id ?? null,
            type: row.type ?? "status_change",
            title: row.title ?? "Notification",
            body: row.body ?? "",
            isRead: Boolean(row.is_read),
            createdAt: row.created_at ?? new Date().toISOString(),
          };

          setRtItems((prev) => {
            if (prev.some((item) => item.id === mapped.id)) {
              return prev;
            }
            return [mapped, ...prev].slice(0, 12);
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${session.userId}`,
        },
        (payload) => {
          const nextRow = payload.new as { id?: string; is_read?: boolean };
          if (!nextRow.id) return;

          if (nextRow.is_read) {
            setLocalReadIds((prev) =>
              nextRow.id ? { ...prev, [nextRow.id]: true } : prev
            );
          }
          setRtItems((prev) =>
            prev.map((item) =>
              item.id === nextRow.id
                ? { ...item, isRead: Boolean(nextRow.is_read) }
                : item
            )
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [session.userId, session.profile.organizationId]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  async function markNotificationRead(id: string) {
    setNotificationActionError(null);
    setBusyNotificationId(id);
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
      });
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setNotificationActionError(
          errPayload.error ?? "Unable to mark notification as read."
        );
        return;
      }

      setLocalReadIds((prev) => ({ ...prev, [id]: true }));
      setRtItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      router.refresh();
    } catch {
      setNotificationActionError(
        "Network error while updating notification status."
      );
    } finally {
      setBusyNotificationId(null);
    }
  }

  async function markAllNotificationsRead() {
    if (markingNotifications || liveUnreadCount === 0) return;
    setNotificationActionError(null);
    setMarkingNotifications(true);
    try {
      const res = await fetch("/api/notifications/read-all", {
        method: "PATCH",
      });
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setNotificationActionError(
          errPayload.error ?? "Unable to mark all notifications as read."
        );
        return;
      }
      setMarkedAllReadCutoffMs(Date.now());
      setRtItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      router.refresh();
    } catch {
      setNotificationActionError(
        "Network error while marking notifications read."
      );
    } finally {
      setMarkingNotifications(false);
    }
  }

  const role = session.profile.role;
  const dashboardHref = `/dashboard/${role}`;
  const displayName = session.profile.fullName || session.email;
  const complaintsLabel =
    role === "technician"
      ? "Assigned Tasks"
      : role === "reporter"
        ? "My Complaints"
        : "Complaints";

  const isDashboardActive = pathname === dashboardHref;
  const isAnalyticsActive = pathname.startsWith("/dashboard/admin/analytics");
  const isMembersActive = pathname.startsWith("/dashboard/admin/members");
  const isOrgSettingsActive = pathname.startsWith("/dashboard/admin/settings");
  const isAuditLogsActive = pathname.startsWith("/dashboard/admin/audit-logs");
  const isComplaintsActive = pathname.startsWith("/dashboard/complaints");
  const isReportActive = pathname === "/dashboard/reporter/report";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5">
      <div>
        <Link
          href={dashboardHref}
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 rounded-xl px-2 py-1.5"
        >
          <FixFlowMark className="h-8 w-8 shrink-0" />
          <div>
            <span className="block text-base font-semibold tracking-tight text-charcoal">
              FixFlow
            </span>
            <span className="block text-[11px] text-charcoal-subtle">
              {session.organization.name}
            </span>
          </div>
        </Link>

        <nav aria-label="Dashboard navigation" className="mt-7 space-y-1.5">
          <Link
            href={dashboardHref}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isDashboardActive
                ? "border border-sage/60 bg-pale-mint text-charcoal"
                : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
            }`}
          >
            <span>Dashboard</span>
          </Link>

          <Link
            href="/dashboard/complaints"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              isComplaintsActive
                ? "border border-sage/60 bg-pale-mint text-charcoal"
                : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
            }`}
          >
            <span>{complaintsLabel}</span>
          </Link>

          {role === "admin" && (
            <>
              <Link
                href="/dashboard/admin/analytics"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isAnalyticsActive
                    ? "border border-sage/60 bg-pale-mint text-charcoal"
                    : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
                }`}
              >
                <span>Analytics &amp; Reports</span>
              </Link>
              <Link
                href="/dashboard/admin/members"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isMembersActive
                    ? "border border-sage/60 bg-pale-mint text-charcoal"
                    : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
                }`}
              >
                <span>Members &amp; Invites</span>
              </Link>
              <Link
                href="/dashboard/admin/settings"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isOrgSettingsActive
                    ? "border border-sage/60 bg-pale-mint text-charcoal"
                    : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
                }`}
              >
                <span>Organization Settings</span>
              </Link>
              <Link
                href="/dashboard/admin/audit-logs"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isAuditLogsActive
                    ? "border border-sage/60 bg-pale-mint text-charcoal"
                    : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
                }`}
              >
                <span>Audit Logs</span>
              </Link>
            </>
          )}

          {role === "reporter" && (
            <Link
              href="/dashboard/reporter/report"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                isReportActive
                  ? "border border-sage/60 bg-pale-mint text-charcoal"
                  : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
              }`}
            >
              <span>Report a Problem</span>
            </Link>
          )}

          <Link
            href="/dashboard/notifications"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              pathname === "/dashboard/notifications" ||
              (role !== "admin" && pathname.startsWith("/dashboard/notifications"))
                ? "border border-sage/60 bg-pale-mint text-charcoal"
                : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
            }`}
          >
            <span>Notifications</span>
            {liveUnreadCount > 0 && (
              <span className="rounded-full bg-pale-mint px-2 py-0.5 font-mono text-[11px] font-semibold text-charcoal">
                {liveUnreadCount}
              </span>
            )}
          </Link>

          {role === "admin" && (
            <Link
              href="/dashboard/notifications/preferences"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                pathname === "/dashboard/notifications/preferences"
                  ? "border border-sage/60 bg-pale-mint text-charcoal"
                  : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
              }`}
            >
              <span>Notification Preferences</span>
            </Link>
          )}

          <Link
            href="/onboarding"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              pathname === "/onboarding"
                ? "border border-sage/60 bg-pale-mint text-charcoal"
                : "text-charcoal-muted hover:bg-cream/70 hover:text-charcoal"
            }`}
          >
            <span>Profile / Account</span>
          </Link>

          <div
            aria-disabled="true"
            title="Settings will be implemented in an upcoming milestone"
            className="flex cursor-not-allowed items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-charcoal-subtle/75"
          >
            <span>Settings</span>
            <span className="rounded-full border border-light-grey bg-ivory px-2 py-0.5 text-[10px] font-semibold uppercase">
              Soon
            </span>
          </div>
        </nav>
      </div>

      <div className="space-y-3 border-t border-light-grey pt-4">
        <div className="rounded-2xl bg-cream/70 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-semibold text-charcoal">
              {displayName}
            </span>
            <RoleBadge role={role} />
          </div>
          <p className="mt-1 truncate text-[11px] text-charcoal-subtle">
            {session.email}
          </p>
        </div>

        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="w-full rounded-full border border-light-grey bg-ivory px-4 py-2 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
          >
            Sign out
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ivory text-charcoal lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-light-grey bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile collapsible sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-charcoal/25 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-light-grey bg-white shadow-xl">
            <div className="flex items-center justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-light-grey bg-ivory text-charcoal"
              >
                <CloseIcon />
              </button>
            </div>
            <div className="h-[calc(100%-3rem)]">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-light-grey bg-ivory/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-light-grey bg-white text-charcoal hover:bg-cream lg:hidden"
              >
                <MenuIcon />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-lg font-semibold tracking-tight text-charcoal sm:text-xl">
                    {pageTitle}
                  </h1>
                  <span className="hidden rounded-full border border-light-grey bg-white px-2.5 py-0.5 text-xs font-medium text-charcoal-muted sm:inline-flex">
                    {session.organization.name}
                  </span>
                </div>
                <p className="truncate text-xs text-charcoal-muted">
                  {pageSubtitle}
                </p>
              </div>
            </div>

            <div className="relative flex shrink-0 items-center gap-2.5">
              {/* Notification bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen((prev) => !prev);
                    setProfileMenuOpen(false);
                  }}
                  aria-label="Toggle notifications"
                  aria-expanded={notificationsOpen}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-light-grey bg-white text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/40"
                >
                  <BellIcon />
                  {liveUnreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-charcoal px-1 font-mono text-[10px] font-semibold text-white">
                      {liveUnreadCount > 9 ? "9+" : liveUnreadCount}
                    </span>
                  )}
                </button>

                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-light-grey bg-white p-4 shadow-lg">
                    <div className="flex items-center justify-between gap-2 border-b border-light-grey pb-2.5">
                      <span className="text-sm font-semibold text-charcoal">
                        Notifications
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-charcoal-subtle">
                          {liveUnreadCount} unread
                        </span>
                        {liveUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllNotificationsRead()}
                            disabled={markingNotifications}
                            className="rounded-full border border-light-grey bg-ivory px-2 py-0.5 text-[11px] font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:opacity-50"
                          >
                            {markingNotifications ? "Saving..." : "Mark all"}
                          </button>
                        )}
                      </div>
                    </div>

                    {notificationActionError && (
                      <p className="mt-2.5 rounded-xl border border-[#E6C5C5] bg-[#FBF4F4] px-3 py-2 text-[11px] text-[#7A2727]">
                        {notificationActionError}
                      </p>
                    )}

                    {notifications.error ? (
                      <p className="mt-3 text-xs text-[#7A2727]">
                        {notifications.error}
                      </p>
                    ) : liveItems.length === 0 ? (
                      <p className="mt-4 rounded-xl bg-ivory p-4 text-center text-xs text-charcoal-muted">
                        No notifications yet. Updates on complaints and assignments will appear here.
                      </p>
                    ) : (
                      <ul className="mt-3 max-h-72 space-y-2.5 overflow-y-auto">
                        {liveItems.map((item) => (
                          <li
                            key={item.id}
                            className={`rounded-xl border p-3 text-xs ${
                              item.isRead
                                ? "border-light-grey bg-ivory/60"
                                : "border-sage/60 bg-pale-mint/45"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              {item.complaintId ? (
                                <Link
                                  href={`/dashboard/complaints/${item.complaintId}`}
                                  onClick={() => {
                                    setNotificationsOpen(false);
                                    if (!item.isRead) {
                                      void markNotificationRead(item.id);
                                    }
                                  }}
                                  className="font-semibold text-charcoal hover:underline"
                                >
                                  {item.title}
                                </Link>
                              ) : (
                                <p className="font-semibold text-charcoal">
                                  {item.title}
                                </p>
                              )}
                              {!item.isRead && (
                                <button
                                  type="button"
                                  onClick={() => void markNotificationRead(item.id)}
                                  disabled={busyNotificationId === item.id}
                                  className="shrink-0 text-[10px] font-medium text-sage-deep underline hover:text-charcoal disabled:opacity-50"
                                >
                                  {busyNotificationId === item.id
                                    ? "..."
                                    : "Read"}
                                </button>
                              )}
                            </div>
                            <p className="mt-0.5 text-charcoal-muted">
                              {item.body}
                            </p>
                            <p className="mt-1.5 font-mono text-[10px] text-charcoal-subtle">
                              {formatShortDateTime(item.createdAt)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex items-center justify-between border-t border-light-grey pt-2.5 text-[11px] font-medium">
                      <Link
                        href="/dashboard/notifications"
                        onClick={() => setNotificationsOpen(false)}
                        className="text-charcoal hover:underline"
                      >
                        View all notifications
                      </Link>
                      <Link
                        href="/dashboard/notifications/preferences"
                        onClick={() => setNotificationsOpen(false)}
                        className="text-charcoal-muted hover:text-charcoal hover:underline"
                      >
                        Preferences
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Profile menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((prev) => !prev);
                    setNotificationsOpen(false);
                  }}
                  aria-expanded={profileMenuOpen}
                  className="inline-flex items-center gap-2 rounded-xl border border-light-grey bg-white px-3 py-2 text-left transition-colors hover:border-sage hover:bg-cream/60"
                >
                  <div className="hidden text-right sm:block">
                    <span className="block max-w-36 truncate text-xs font-semibold text-charcoal">
                      {displayName}
                    </span>
                  </div>
                  <RoleBadge role={role} />
                  <ChevronDownIcon className="h-4 w-4 text-charcoal-muted" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-light-grey bg-white p-3.5 shadow-lg">
                    <div className="border-b border-light-grey pb-3">
                      <p className="truncate text-sm font-semibold text-charcoal">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-charcoal-muted">
                        {session.email}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <RoleBadge role={role} />
                        <span className="truncate text-xs text-charcoal-subtle">
                          {session.organization.name}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <Link
                        href="/dashboard/notifications/preferences"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-xs font-medium text-charcoal transition-colors hover:bg-cream"
                      >
                        Notification Preferences
                      </Link>
                      <Link
                        href="/onboarding"
                        onClick={() => setProfileMenuOpen(false)}
                        className="block rounded-xl px-3 py-2 text-xs font-medium text-charcoal transition-colors hover:bg-cream"
                      >
                        Account &amp; Organization Info
                      </Link>
                      <form action="/auth/signout" method="post">
                        <button
                          type="submit"
                          className="w-full rounded-xl px-3 py-2 text-left text-xs font-medium text-[#7A2727] transition-colors hover:bg-[#FBF4F4]"
                        >
                          Sign out
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
