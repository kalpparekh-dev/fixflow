interface StatCardProps {
  label: string;
  value: number | string;
  helper?: string;
  accent?: "default" | "neon" | "cobalt" | "grey" | "alert";
}

const ACCENT_CLASSES: Record<NonNullable<StatCardProps["accent"]>, string> = {
  default: "border-neutral-grey bg-white",
  neon: "border-2 border-ink bg-neon",
  cobalt: "border-cobalt bg-cobalt text-white",
  grey: "border-neutral-grey bg-surface-grey",
  alert: "border-error-border bg-error-soft",
};

export function StatCard({
  label,
  value,
  helper,
  accent = "default",
}: StatCardProps) {
  const isCobalt = accent === "cobalt";
  const isNeon = accent === "neon";

  const labelColor = isCobalt
    ? "text-white/90"
    : isNeon
      ? "text-ink"
      : accent === "alert"
        ? "text-error-ink"
        : "text-muted";

  const valueColor = isCobalt
    ? "text-white"
    : accent === "alert"
      ? "text-error-ink"
      : "text-ink";

  const helperColor = isCobalt
    ? "text-white/85"
    : isNeon
      ? "text-ink-soft"
      : accent === "alert"
        ? "text-error-ink/85"
        : "text-muted";

  return (
    <div
      className={`rounded-2xl border p-5 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.16)] ${ACCENT_CLASSES[accent]}`}
    >
      <p className={`text-xs font-semibold tracking-wide uppercase ${labelColor}`}>
        {label}
      </p>
      <p className={`mt-3 text-3xl font-bold tracking-tight ${valueColor}`}>
        {value}
      </p>
      {helper && <p className={`mt-1.5 text-xs ${helperColor}`}>{helper}</p>}
    </div>
  );
}
