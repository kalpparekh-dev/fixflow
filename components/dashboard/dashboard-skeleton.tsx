export function DashboardSkeleton() {
  return (
    <div
      className="min-h-screen bg-ivory p-4 sm:p-6 lg:p-8"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="mx-auto max-w-7xl space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl bg-white border border-light-grey" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-28 rounded-2xl bg-white border border-light-grey" />
          <div className="h-28 rounded-2xl bg-white border border-light-grey" />
          <div className="h-28 rounded-2xl bg-white border border-light-grey" />
          <div className="h-28 rounded-2xl bg-white border border-light-grey" />
        </div>
        <div className="h-72 rounded-3xl bg-white border border-light-grey" />
      </div>
    </div>
  );
}
