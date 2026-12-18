"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AuthAlert } from "@/components/auth/auth-alert";
import { formatShortDateTime } from "@/components/dashboard/formatters";
import type { OrgOutboxHealthSummary } from "@/lib/email/outbox-worker";

interface NotificationPreferencesState {
  assignmentEmails: boolean;
  statusEmails: boolean;
  resolutionEmails: boolean;
  alertEmails: boolean;
  updatedAt: string | null;
}

interface NotificationPreferencesFormProps {
  initialPreferences: NotificationPreferencesState;
  initialLoadError?: string | null;
  isAdmin: boolean;
  outboxHealth: OrgOutboxHealthSummary | null;
}

const PREF_ITEMS: Array<{
  key: "assignmentEmails" | "statusEmails" | "resolutionEmails" | "alertEmails";
  title: string;
  description: string;
}> = [
  {
    key: "assignmentEmails",
    title: "Assignment Emails",
    description:
      "Receive an email when a maintenance complaint is assigned to your technician queue.",
  },
  {
    key: "statusEmails",
    title: "Complaint Status Emails",
    description:
      "Receive submission confirmations as a reporter or reopened ticket notices as a technician.",
  },
  {
    key: "resolutionEmails",
    title: "Resolution Verification Emails",
    description:
      "Receive an email prompt when work is finished and awaiting your confirmation and feedback.",
  },
  {
    key: "alertEmails",
    title: "Important Overdue & SLA Alerts",
    description:
      "Receive email alerts when unresolved assigned or organization tickets exceed department SLA deadlines.",
  },
];

export function NotificationPreferencesForm({
  initialPreferences,
  initialLoadError = null,
  isAdmin,
  outboxHealth,
}: NotificationPreferencesFormProps) {
  const router = useRouter();
  const [prefs, setPrefs] = useState(initialPreferences);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(initialLoadError);
  const [success, setSuccess] = useState<string | null>(null);

  const [adminActionBusy, setAdminActionBusy] = useState(false);
  const [adminActionMessage, setAdminActionMessage] = useState<string | null>(
    null
  );
  const [adminActionError, setAdminActionError] = useState<string | null>(null);

  function toggleField(
    key: "assignmentEmails" | "statusEmails" | "resolutionEmails" | "alertEmails"
  ) {
    setSuccess(null);
    setError(null);
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assignmentEmails: prefs.assignmentEmails,
          statusEmails: prefs.statusEmails,
          resolutionEmails: prefs.resolutionEmails,
          alertEmails: prefs.alertEmails,
        }),
      });

      const payload = (await res.json()) as {
        preferences?: NotificationPreferencesState;
        error?: string;
      };

      if (!res.ok || !payload.preferences) {
        setError(payload.error ?? "Unable to save preferences.");
        return;
      }

      setPrefs(payload.preferences);
      setSuccess("Notification preferences saved.");
      router.refresh();
    } catch {
      setError("Network error while saving preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function runAdminAction(mode: "sweep" | "retry") {
    if (!isAdmin || adminActionBusy) return;
    setAdminActionBusy(true);
    setAdminActionMessage(null);
    setAdminActionError(null);

    try {
      const url =
        mode === "sweep"
          ? "/api/notifications/sla-sweep"
          : "/api/notifications/outbox/process?retryFailed=1";
      const res = await fetch(url, { method: "POST" });
      const payload = (await res.json()) as {
        alertsCreated?: number;
        summary?: {
          claimed: number;
          accepted: number;
          skipped: number;
          failed: number;
          providerConfigured: boolean;
        };
        outboxSummary?: {
          claimed: number;
          accepted: number;
          skipped: number;
          failed: number;
          providerConfigured: boolean;
        };
        error?: string;
      };

      if (!res.ok) {
        setAdminActionError(payload.error ?? "Action failed.");
        return;
      }

      const summary = payload.summary ?? payload.outboxSummary;
      if (mode === "sweep") {
        setAdminActionMessage(
          `Created ${payload.alertsCreated ?? 0} overdue alert(s). Outbox run: ${summary?.accepted ?? 0} accepted, ${summary?.skipped ?? 0} skipped, ${summary?.failed ?? 0} failed.`
        );
      } else {
        setAdminActionMessage(
          `Processed ${summary?.claimed ?? 0} queued email(s): ${summary?.accepted ?? 0} accepted by provider, ${summary?.skipped ?? 0} skipped, ${summary?.failed ?? 0} failed.`
        );
      }
      router.refresh();
    } catch {
      setAdminActionError("Network error while running email queue action.");
    } finally {
      setAdminActionBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/notifications"
          className="inline-flex items-center rounded-full border border-cobalt-border bg-white px-4 py-2 text-xs font-semibold text-cobalt transition-colors hover:bg-cobalt-soft"
        >
          Back to Notifications
        </Link>
        {prefs.updatedAt && (
          <span className="font-mono text-[11px] text-muted">
            Last saved {formatShortDateTime(prefs.updatedAt)}
          </span>
        )}
      </div>

      <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)] sm:p-8">
        <div className="rounded-2xl border-2 border-ink bg-neon p-4">
          <h2 className="text-base font-bold text-ink">
            Optional Transactional Email Preferences
          </h2>
          <p className="mt-1 text-xs text-ink-soft">
            Control which operational workflow emails FixFlow sends to your account email address. In-app notifications remain active so you never miss updates inside the dashboard.
          </p>
        </div>

        <div className="mt-4 rounded-2xl border border-cobalt-border bg-cobalt-soft px-4 py-3 text-xs text-ink">
          <strong className="text-cobalt">Security-critical account emails</strong> (email verification, password resets, and organization invitations) are always enabled and cannot be turned off.
        </div>

        {error && (
          <div className="mt-4">
            <AuthAlert variant="error" message={error} />
          </div>
        )}
        {success && (
          <div className="mt-4">
            <AuthAlert variant="success" message={success} />
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {PREF_ITEMS.map((item) => {
            const enabled = prefs[item.key];
            return (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-neutral-grey bg-surface-grey p-4 transition-colors hover:border-cobalt hover:bg-white"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    {item.title}
                  </p>
                  <p className="text-xs leading-relaxed text-muted">
                    {item.description}
                  </p>
                </div>

                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={() => toggleField(item.key)}
                  disabled={saving}
                  className="mt-1 h-5 w-5 shrink-0 rounded border-neutral-grey accent-cobalt"
                />
              </label>
            );
          })}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center rounded-full bg-cobalt px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:opacity-50"
            >
              {saving ? "Saving Preferences..." : "Save Preferences"}
            </button>
          </div>
        </form>
      </section>

      {isAdmin && outboxHealth && (
        <section className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)] sm:p-8 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-neutral-grey bg-surface-grey p-4">
            <div>
              <h2 className="text-base font-bold text-ink">
                Organization Email Outbox &amp; SLA Alerts (Admin)
              </h2>
              <p className="mt-1 text-xs text-ink-soft">
                Durable email queue status (no recipient emails or internal notes displayed). Provider status:{" "}
                <strong className="text-cobalt">
                  {outboxHealth.providerConfigured
                    ? "Resend configured"
                    : "RESEND_API_KEY not configured"}
                </strong>
                .
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void runAdminAction("sweep")}
                disabled={adminActionBusy || !outboxHealth.adminClientConfigured}
                className="rounded-full border border-ink bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-neon disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adminActionBusy ? "Running..." : "Check Overdue Alerts"}
              </button>
              <button
                type="button"
                onClick={() => void runAdminAction("retry")}
                disabled={adminActionBusy || !outboxHealth.adminClientConfigured}
                className="rounded-full bg-cobalt px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {adminActionBusy ? "Processing..." : "Process / Retry Queue"}
              </button>
            </div>
          </div>

          {!outboxHealth.adminClientConfigured && (
            <AuthAlert
              variant="info"
              message="Outbox queue diagnostics and manual queue workers are disabled because server administrator credentials are not configured in the environment. Your personal email preferences above remain fully active."
            />
          )}

          {adminActionError && (
            <AuthAlert variant="error" message={adminActionError} />
          )}
          {adminActionMessage && (
            <AuthAlert variant="info" message={adminActionMessage} />
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-2xl border-2 border-ink bg-neon p-3">
              <p className="font-bold text-ink">Pending</p>
              <p className="mt-1 font-mono text-lg font-bold text-ink">
                {outboxHealth.counts.pending}
              </p>
            </div>
            <div className="rounded-2xl border border-cobalt-border bg-cobalt-soft p-3">
              <p className="font-bold text-cobalt">Accepted by Resend</p>
              <p className="mt-1 font-mono text-lg font-bold text-cobalt">
                {outboxHealth.counts.accepted}
              </p>
            </div>
            <div className="rounded-2xl border border-error-border bg-error-soft p-3">
              <p className="font-bold text-error-ink">Failed / Retryable</p>
              <p className="mt-1 font-mono text-lg font-bold text-error-ink">
                {outboxHealth.counts.failed}
              </p>
            </div>
            <div className="rounded-2xl border border-neutral-grey bg-surface-grey p-3">
              <p className="font-semibold text-muted">Skipped (Prefs)</p>
              <p className="mt-1 font-mono text-lg font-bold text-ink">
                {outboxHealth.counts.skipped}
              </p>
            </div>
          </div>

          {outboxHealth.recentAttempts.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-grey bg-surface-grey text-ink">
                    <th className="py-2 pr-3 font-semibold">Event</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 px-2 text-right font-semibold">Attempts</th>
                    <th className="py-2 px-2 font-semibold">Last Error</th>
                    <th className="py-2 pl-2 text-right font-semibold">Queued</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-grey">
                  {outboxHealth.recentAttempts.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-3 font-semibold text-ink">
                        {row.eventType.replace(/_/g, " ")}
                      </td>
                      <td className="py-2.5 px-2 font-mono text-muted">
                        {row.status}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-muted">
                        {row.attempts}
                      </td>
                      <td className="py-2.5 px-2 max-w-xs truncate text-muted">
                        {row.lastError ?? "—"}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono text-muted">
                        {formatShortDateTime(row.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
