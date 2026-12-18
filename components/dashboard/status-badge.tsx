const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
  open: {
    label: "Open",
    classes: "border-neutral-grey bg-surface-grey text-ink",
  },
  pending: {
    label: "Pending Acceptance",
    classes: "border-neutral-grey bg-surface-grey text-ink",
  },
  assigned: {
    label: "Assigned",
    classes: "border-cobalt-border bg-cobalt-soft text-cobalt",
  },
  accepted: {
    label: "Accepted",
    classes: "border-cobalt-border bg-cobalt-soft text-cobalt",
  },
  in_progress: {
    label: "In Progress",
    classes: "border-cobalt-border bg-cobalt-soft text-cobalt font-semibold",
  },
  awaiting_confirmation: {
    label: "Awaiting Confirmation",
    classes: "border-ink bg-neon text-ink font-semibold",
  },
  completed: {
    label: "Completed",
    classes: "border-cobalt bg-cobalt text-white font-semibold",
  },
  resolved: {
    label: "Resolved",
    classes: "border-cobalt bg-cobalt text-white font-semibold",
  },
  closed: {
    label: "Closed",
    classes: "border-neutral-grey bg-surface-grey text-muted",
  },
  reopened: {
    label: "Reopened",
    classes: "border-error-border bg-error-soft text-error-ink",
  },
  declined: {
    label: "Declined",
    classes: "border-error-border bg-error-soft text-error-ink",
  },
};

const PRIORITY_STYLES: Record<string, { label: string; classes: string }> = {
  low: {
    label: "Low",
    classes: "border-neutral-grey bg-surface-grey text-muted",
  },
  medium: {
    label: "Medium",
    classes: "border-neutral-grey bg-white text-ink",
  },
  high: {
    label: "High",
    classes: "border-ink bg-neon text-ink font-semibold",
  },
  urgent: {
    label: "Urgent",
    classes: "border-error-border bg-error-soft text-error-ink font-semibold",
  },
};

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  technician: "Technician",
  reporter: "Reporter",
};

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_STYLES[status] ?? {
    label: status.replace(/_/g, " "),
    classes: "border-neutral-grey bg-surface-grey text-ink",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${entry.classes}`}
    >
      {entry.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const entry = PRIORITY_STYLES[priority] ?? {
    label: priority,
    classes: "border-neutral-grey bg-surface-grey text-ink",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${entry.classes}`}
    >
      {entry.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-0.5 text-xs font-semibold text-cobalt">
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-error-border bg-error-soft px-2.5 py-0.5 text-xs font-semibold text-error-ink">
      Overdue
    </span>
  );
}
