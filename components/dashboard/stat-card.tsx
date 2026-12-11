interface StatCardProps {
  label: string;
  value: number | string;
  helper?: string;
  accent?: "default" | "mint" | "cream" | "alert";
}

const ACCENT_CLASSES: Record<NonNullable<StatCardProps["accent"]>, string> = {
  default: "border-light-grey bg-white",
  mint: "border-sage/60 bg-pale-mint/45",
  cream: "border-light-grey bg-cream/65",
  alert: "border-[#E6C5C5] bg-[#FBF4F4]/70",
};

export function StatCard({
  label,
  value,
  helper,
  accent = "default",
}: StatCardProps) {
  return (
    <div
      className={`rounded-2xl border p-5 shadow-[0_8px_24px_-18px_rgba(35,40,36,0.1)] ${ACCENT_CLASSES[accent]}`}
    >
      <p className="text-xs font-semibold tracking-wide text-charcoal-muted uppercase">
        {label}
      </p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-charcoal">
        {value}
      </p>
      {helper && (
        <p className="mt-1.5 text-xs text-charcoal-subtle">{helper}</p>
      )}
    </div>
  );
}
