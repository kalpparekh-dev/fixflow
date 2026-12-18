import { getAppBaseUrl } from "@/lib/env";

export type OutboxEmailEventType =
  | "complaint_submitted"
  | "assignment_created"
  | "complaint_awaiting_verification"
  | "complaint_reopened"
  | "complaint_overdue";

interface EmailRenderResult {
  subject: string;
  html: string;
  text: string;
}

const EVENT_COPY: Record<
  OutboxEmailEventType,
  { heading: string; intro: string; ctaLabel: string }
> = {
  complaint_submitted: {
    heading: "Complaint Received",
    intro:
      "Your maintenance complaint has been logged with your organization and queued for review.",
    ctaLabel: "Track Complaint Status",
  },
  assignment_created: {
    heading: "New Maintenance Task Assigned",
    intro:
      "You have been assigned to a maintenance complaint. Review the task details and accept or decline in FixFlow.",
    ctaLabel: "Open Assigned Task",
  },
  complaint_awaiting_verification: {
    heading: "Resolution Ready for Your Verification",
    intro:
      "Your assigned technician marked the repair complete and requested your confirmation.",
    ctaLabel: "Verify & Leave Feedback",
  },
  complaint_reopened: {
    heading: "Complaint Reopened for Follow-Up",
    intro:
      "The reporter indicated this issue requires additional attention and reopened the ticket.",
    ctaLabel: "Review Reopened Ticket",
  },
  complaint_overdue: {
    heading: "SLA Deadline Exceeded",
    intro:
      "This unresolved complaint has passed its target department SLA deadline and requires prompt attention.",
    ctaLabel: "Inspect Overdue Complaint",
  },
};

export function escapeHtml(raw: unknown): string {
  const str = typeof raw === "string" ? raw : String(raw ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeSafeDashboardPath(rawPath: unknown): string {
  if (typeof rawPath !== "string") return "/dashboard";
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith("/dashboard") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return "/dashboard";
  }
  return trimmed;
}

function asCleanLabel(raw: unknown, fallback: string, maxLen = 180): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/[\r\n\0]+/g, " ").trim();
  return cleaned ? cleaned.slice(0, maxLen) : fallback;
}

export function renderComplaintEmail(
  eventType: string,
  subject: string,
  rawPayload: unknown
): EmailRenderResult {
  const payload =
    rawPayload && typeof rawPayload === "object" && !Array.isArray(rawPayload)
      ? (rawPayload as Record<string, unknown>)
      : {};

  const copy =
    EVENT_COPY[eventType as OutboxEmailEventType] ?? EVENT_COPY.complaint_submitted;

  const recipientName = asCleanLabel(payload.recipientName, "FixFlow Member", 80);
  const ticketCode = asCleanLabel(payload.ticketCode, "Ticket", 40);
  const title = asCleanLabel(payload.title, "Maintenance complaint", 160);
  const category = asCleanLabel(payload.category, "general", 40).replace(/_/g, " ");
  const priority = asCleanLabel(payload.priority, "medium", 20);
  const status = asCleanLabel(payload.status, "open", 40).replace(/_/g, " ");
  const dueAt =
    typeof payload.dueAt === "string" && payload.dueAt.trim()
      ? payload.dueAt.trim().slice(0, 40)
      : null;

  const safePath = sanitizeSafeDashboardPath(payload.complaintPath);
  const actionUrl = `${getAppBaseUrl()}${safePath}`;
  const cleanSubject = subject.replace(/[\r\n\0]+/g, " ").trim().slice(0, 200);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(cleanSubject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#F6F6F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:2px solid #111111;border-radius:20px;overflow:hidden;">
      <tr>
        <td style="padding:24px 28px;background-color:#F5FF00;border-bottom:2px solid #111111;">
          <p style="margin:0;font-size:13px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#111111;">FixFlow</p>
          <p style="margin:4px 0 0;font-size:12px;font-weight:700;color:#0864E8;">Report it. Track it. Fix it.</p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#111111;">${escapeHtml(copy.heading)}</h1>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#6B7280;">Hi ${escapeHtml(recipientName)},</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#6B7280;">${escapeHtml(copy.intro)}</p>

          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F6F6F6;border:1px solid #E8E8E8;border-radius:14px;padding:16px;margin-bottom:24px;">
            <tr>
              <td style="padding:4px 0;font-size:12px;color:#6B7280;">Ticket Code</td>
              <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0864E8;text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;">${escapeHtml(ticketCode)}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;font-size:12px;color:#6B7280;">Title</td>
              <td style="padding:4px 0;font-size:13px;font-weight:600;color:#111111;text-align:right;">${escapeHtml(title)}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;font-size:12px;color:#6B7280;">Category / Priority</td>
              <td style="padding:4px 0;font-size:13px;color:#111111;text-align:right;text-transform:capitalize;">${escapeHtml(category)} · ${escapeHtml(priority)}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;font-size:12px;color:#6B7280;">Current Status</td>
              <td style="padding:4px 0;font-size:13px;font-weight:700;color:#0864E8;text-align:right;text-transform:capitalize;">${escapeHtml(status)}</td>
            </tr>
            ${
              dueAt
                ? `<tr>
              <td style="padding:4px 0;font-size:12px;color:#6B7280;">SLA Due (UTC)</td>
              <td style="padding:4px 0;font-size:12px;color:#111111;text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;">${escapeHtml(dueAt)}</td>
            </tr>`
                : ""
            }
          </table>

          <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background-color:#0864E8;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:12px 22px;border-radius:999px;">
            ${escapeHtml(copy.ctaLabel)}
          </a>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;background-color:#EBF3FE;border-top:1px solid #E8E8E8;font-size:11px;line-height:1.5;color:#222222;">
          You received this operational update from FixFlow. Manage your optional email preferences in Dashboard → Notifications → Preferences.
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `FixFlow — ${copy.heading}`,
    "",
    `Hi ${recipientName},`,
    "",
    copy.intro,
    "",
    `Ticket: ${ticketCode}`,
    `Title: ${title}`,
    `Category: ${category}`,
    `Priority: ${priority}`,
    `Status: ${status}`,
    ...(dueAt ? [`SLA Due (UTC): ${dueAt}`] : []),
    "",
    `${copy.ctaLabel}: ${actionUrl}`,
  ].join("\n");

  return {
    subject: cleanSubject,
    html,
    text,
  };
}
