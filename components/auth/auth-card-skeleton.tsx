export function AuthCardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-28 rounded-lg bg-light-grey" />
      <div className="h-10 w-full rounded-xl bg-light-grey" />
      <div className="h-4 w-24 rounded-lg bg-light-grey" />
      <div className="h-10 w-full rounded-xl bg-light-grey" />
      <div className="h-11 w-full rounded-full bg-cream" />
    </div>
  );
}
