import { ArrowRightIcon, FeatureIcon } from "@/components/icons";
import { FACILITY_TYPES, SAMPLE_TICKET } from "@/data/landing-content";

export function HeroSection() {
  return (
    <section
      id="top"
      className="relative overflow-hidden border-b-2 border-ink bg-neon pt-14 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-ink bg-white px-3.5 py-1.5 text-xs font-bold tracking-wide text-ink shadow-xs">
              <span className="h-2.5 w-2.5 rounded-full bg-cobalt" aria-hidden="true" />
              Smart Complaint &amp; Maintenance Platform
            </div>

            <h1 className="mt-6 text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-[3.55rem] lg:leading-[1.08]">
              Report it. Track it.{" "}
              <span className="inline-block rounded-2xl bg-cobalt px-4 py-0.5 text-white shadow-sm">
                Fix it.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base font-medium leading-relaxed text-ink-soft sm:text-lg">
              FixFlow gives colleges, hostels, apartment societies, and offices
              one centralized workspace to capture maintenance issues, route
              them automatically, and track every repair to completion.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-cobalt px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cobalt-hover"
              >
                Explore How It Works
                <ArrowRightIcon className="h-4 w-4" />
              </a>
              <a
                href="#roles"
                className="inline-flex items-center justify-center rounded-full border-2 border-ink bg-white px-6 py-3 text-sm font-bold text-ink transition-colors hover:bg-ink hover:text-white"
              >
                See User Roles
              </a>
            </div>

            <div className="mt-10 border-t-2 border-ink/15 pt-6">
              <p className="text-xs font-bold tracking-wider text-ink uppercase">
                Built for shared spaces at any scale
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {FACILITY_TYPES.map((facility) => (
                  <span
                    key={facility}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-white px-3.5 py-1.5 text-xs font-semibold text-ink shadow-2xs"
                  >
                    <FeatureIcon name="building" className="h-3.5 w-3.5 text-cobalt" />
                    {facility}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_20px_44px_-22px_rgba(17,17,17,0.3)]">
              <div className="flex items-start justify-between gap-4 border-b-2 border-ink bg-cobalt px-6 py-5 sm:px-7">
                <div>
                  <span className="text-xs font-bold tracking-wide text-neon uppercase">
                    Sample Ticket · {SAMPLE_TICKET.id}
                  </span>
                  <h2 className="mt-1 text-base font-bold text-white">
                    {SAMPLE_TICKET.location}
                  </h2>
                  <p className="text-xs text-white/85">
                    {SAMPLE_TICKET.facilityType}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-ink bg-neon px-3 py-1 text-xs font-bold text-ink shadow-2xs">
                  {SAMPLE_TICKET.status}
                </span>
              </div>

              <div className="p-6 sm:p-7">
                <div className="rounded-2xl border border-neutral-grey bg-surface-grey p-4">
                  <p className="text-sm font-bold text-ink">
                    &ldquo;{SAMPLE_TICKET.title}&rdquo;
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-cobalt-border bg-cobalt-soft px-2.5 py-1 text-xs font-semibold text-cobalt">
                      <FeatureIcon name="spark" className="h-3.5 w-3.5 text-cobalt" />
                      {SAMPLE_TICKET.category}
                    </span>
                    <span className="rounded-full border border-ink bg-neon px-2.5 py-1 text-xs font-bold text-ink">
                      Priority: {SAMPLE_TICKET.priority}
                    </span>
                  </div>
                </div>

                <div className="mt-5">
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>{SAMPLE_TICKET.assignedTo}</span>
                    <span className="font-bold text-cobalt">{SAMPLE_TICKET.eta}</span>
                  </div>

                  <ol className="mt-4 space-y-3">
                    {SAMPLE_TICKET.timeline.map((step) => (
                      <li key={step.label} className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                            step.current
                              ? "border-cobalt bg-cobalt text-white"
                              : step.completed
                                ? "border-ink bg-neon text-ink"
                                : "border-neutral-grey bg-surface-grey text-muted"
                          }`}
                        >
                          {step.completed ? (
                            <FeatureIcon name="check" className="h-3 w-3" />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-muted" />
                          )}
                        </span>
                        <div className="flex flex-1 items-baseline justify-between gap-2">
                          <span
                            className={`text-xs ${
                              step.current
                                ? "font-bold text-cobalt"
                                : step.completed
                                  ? "font-semibold text-ink"
                                  : "text-muted"
                            }`}
                          >
                            {step.label}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] text-muted">
                            {step.timestamp}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
