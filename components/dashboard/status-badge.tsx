const STATUS_STYLES: Record<string, { label: string; classes: string }> = {
  open: {
    label: "Open",
    classes: "border-light-grey bg-cream text-charcoal",
  },
  pending: {
    label: "Pending Acceptance",
    classes: "border-light-grey bg-cream text-charcoal",
  },
  assigned: {
    label: "Assigned",
    classes: "border-sage/60 bg-ivory text-charcoal",
  },
  accepted: {
    label: "Accepted",
    classes: "border-sage/70 bg-pale-mint/60 text-charcoal",
  },
  in_progress: {
    label: "In Progress",
    classes: "border-sage bg-pale-mint text-charcoal",
  },
  awaiting_confirmation: {
    label: "Awaiting Confirmation",
    classes: "border-sage/70 bg-cream text-charcoal",
  },
  completed: {
    label: "Completed",
    classes: "border-sage bg-pale-mint text-charcoal",
  },
  resolved: {
    label: "Resolved",
    classes: "border-sage bg-pale-mint text-charcoal",
  },
  closed: {
    label: "Closed",
    classes: "border-light-grey bg-light-grey text-charcoal-muted",
  },
  reopened: {
    label: "Reopened",
    classes: "border-[#E3C9B6] bg-[#FAF1EA] text-[#6E4427]",
  },
  declined: {
    label: "Declined",
    classes: "border-[#E6C5C5] bg-[#FBF4F4] text-[#7A2727]",
  },
};

const PRIORITY_STYLES: Record<string, { label: string; classes: string }> = {
  low: {
    label: "Low",
    classes: "border-light-grey bg-ivory text-charcoal-muted",
  },
  medium: {
    label: "Medium",
    classes: "border-light-grey bg-cream/80 text-charcoal",
  },
  high: {
    label: "High",
    classes: "border-[#E3C9B6] bg-[#FAF1EA] text-[#6E4427]",
  },
  urgent: {
    label: "Urgent",
    classes: "border-[#E6C5C5] bg-[#FBF4F4] text-[#7A2727]",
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
    classes: "border-light-grey bg-ivory text-charcoal",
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
    classes: "border-light-grey bg-ivory text-charcoal",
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
    <span className="inline-flex items-center rounded-full border border-sage/70 bg-pale-mint px-2.5 py-0.5 text-xs font-semibold text-charcoal">
      {ROLE_LABELS[role] ?? role}
    </span>
  );
}

export function OverdueBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-[#E6C5C5] bg-[#FBF4F4] px-2.5 py-0.5 text-xs font-semibold text-[#7A2727]">
      Overdue
    </span>
  );
}
