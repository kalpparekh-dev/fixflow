export function AuthCardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-28 rounded-lg bg-neutral-grey" />
      <div className="h-10 w-full rounded-xl bg-neutral-grey" />
      <div className="h-4 w-24 rounded-lg bg-neutral-grey" />
      <div className="h-10 w-full rounded-xl bg-neutral-grey" />
      <div className="h-11 w-full rounded-full bg-cobalt-soft" />
    </div>
  );
}
