import type { DistributionRow } from "@/lib/dashboard/queries";

interface BarBreakdownCardProps {
  title: string;
  subtitle: string;
  rows: DistributionRow[];
  emptyMessage: string;
  barTone?: "cobalt" | "neon" | "ink";
}

export function BarBreakdownCard({
  title,
  subtitle,
  rows,
  emptyMessage,
  barTone = "cobalt",
}: BarBreakdownCardProps) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...rows.map((r) => r.count), 1);
  const isNeonHeader = barTone === "neon";
  const isInkTone = barTone === "ink";
  const fillClass = isNeonTone(barTone);

  return (
    <section
      className={`overflow-hidden rounded-3xl border-2 bg-white shadow-[0_10px_28px_-18px_rgba(17,17,17,0.14)] ${
        isNeonHeader ? "border-ink" : "border-ink"
      }`}
    >
      <div
        className={`border-b-2 border-ink px-6 py-4 ${
          isNeonHeader
            ? "bg-neon"
            : isInkTone
              ? "bg-surface-grey"
              : "bg-cobalt-soft"
        }`}
      >
        <h2 className="text-base font-bold text-ink">{title}</h2>
        <p className="mt-1 text-xs text-ink-soft">{subtitle}</p>
      </div>

      <div className="p-6">
        {total === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-grey bg-surface-grey px-4 py-8 text-center text-sm text-muted">
            {emptyMessage}
          </div>
        ) : (
          <ul className="space-y-3.5">
            {rows.map((row) => {
              const widthPercent = Math.round((row.count / maxCount) * 100);
              const sharePercent = Math.round((row.count / total) * 100);
              return (
                <li key={row.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">{row.label}</span>
                    <span className="font-mono text-muted">
                      {row.count} ({sharePercent}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-neutral-grey">
                    <div
                      className={`h-full rounded-full transition-all ${fillClass}`}
                      style={{ width: `${row.count > 0 ? Math.max(widthPercent, 4) : 0}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function isNeonTone(barTone: NonNullable<BarBreakdownCardProps["barTone"]>) {
  if (barTone === "neon") return "bg-cobalt";
  if (barTone === "ink") return "bg-ink";
  return "bg-cobalt";
}
