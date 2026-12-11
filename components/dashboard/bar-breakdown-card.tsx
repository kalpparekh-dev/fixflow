import type { DistributionRow } from "@/lib/dashboard/queries";

interface BarBreakdownCardProps {
  title: string;
  subtitle: string;
  rows: DistributionRow[];
  emptyMessage: string;
  barTone?: "sage" | "charcoal";
}

export function BarBreakdownCard({
  title,
  subtitle,
  rows,
  emptyMessage,
  barTone = "sage",
}: BarBreakdownCardProps) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = Math.max(...rows.map((r) => r.count), 1);

  return (
    <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
      <div className="border-b border-light-grey pb-4">
        <h2 className="text-base font-semibold text-charcoal">{title}</h2>
        <p className="mt-1 text-xs text-charcoal-muted">{subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-sm text-charcoal-muted">
          {emptyMessage}
        </div>
      ) : (
        <ul className="mt-5 space-y-3.5">
          {rows.map((row) => {
            const widthPercent = Math.round((row.count / maxCount) * 100);
            const sharePercent = Math.round((row.count / total) * 100);
            return (
              <li key={row.key}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-charcoal">{row.label}</span>
                  <span className="font-mono text-charcoal-muted">
                    {row.count} ({sharePercent}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-light-grey">
                  <div
                    className={`h-full rounded-full transition-all ${
                      barTone === "sage" ? "bg-sage" : "bg-charcoal/75"
                    }`}
                    style={{ width: `${row.count > 0 ? Math.max(widthPercent, 4) : 0}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
