export function DashboardSkeleton() {
  return (
    <div
      className="min-h-screen bg-surface-grey p-4 sm:p-6 lg:p-8"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="mx-auto max-w-7xl space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl border border-neutral-grey bg-white" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 rounded-2xl border border-neutral-grey bg-white" />
          <div className="h-28 rounded-2xl border-2 border-ink bg-neon/65" />
          <div className="h-28 rounded-2xl border border-cobalt-border bg-cobalt-soft/80" />
          <div className="h-28 rounded-2xl border border-neutral-grey bg-white" />
        </div>
        <div className="h-72 rounded-3xl border-2 border-ink bg-white" />
      </div>
    </div>
  );
}
