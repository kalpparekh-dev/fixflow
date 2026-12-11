import { ArrowRightIcon, FeatureIcon } from "@/components/icons";
import { FACILITY_TYPES, SAMPLE_TICKET } from "@/data/landing-content";

export function HeroSection() {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-ivory pt-14 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-sage/60 bg-pale-mint px-3.5 py-1.5 text-xs font-semibold tracking-wide text-charcoal">
              <span className="h-2 w-2 rounded-full bg-sage-deep" aria-hidden="true" />
              Smart Complaint &amp; Maintenance Platform
            </div>

            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-charcoal sm:text-5xl lg:text-[3.4rem] lg:leading-[1.1]">
              Report it. Track it.{" "}
              <span className="inline-block rounded-2xl bg-pale-mint px-3 py-0.5 text-charcoal">
                Fix it.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-charcoal-muted sm:text-lg">
              FixFlow gives colleges, hostels, apartment societies, and offices
              one calm, centralized workspace to capture maintenance issues,
              route them automatically, and track every repair to completion.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-charcoal px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-charcoal/90"
              >
                Explore How It Works
                <ArrowRightIcon className="h-4 w-4" />
              </a>
              <a
                href="#roles"
                className="inline-flex items-center justify-center rounded-full border border-light-grey bg-white px-6 py-3 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-cream"
              >
                See User Roles
              </a>
            </div>

            <div className="mt-10 border-t border-light-grey pt-6">
              <p className="text-xs font-semibold tracking-wider text-charcoal-subtle uppercase">
                Built for shared spaces at any scale
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {FACILITY_TYPES.map((facility) => (
                  <span
                    key={facility}
                    className="inline-flex items-center gap-1.5 rounded-full border border-light-grey bg-white px-3.5 py-1.5 text-xs font-medium text-charcoal-muted"
                  >
                    <FeatureIcon name="building" className="h-3.5 w-3.5 text-sage-deep" />
                    {facility}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_16px_40px_-22px_rgba(35,40,36,0.14)] sm:p-7">
              <div className="flex items-start justify-between gap-4 border-b border-light-grey pb-4">
                <div>
                  <span className="text-xs font-medium text-charcoal-subtle">
                    Sample Ticket · {SAMPLE_TICKET.id}
                  </span>
                  <h2 className="mt-1 text-base font-semibold text-charcoal">
                    {SAMPLE_TICKET.location}
                  </h2>
                  <p className="text-xs text-charcoal-muted">
                    {SAMPLE_TICKET.facilityType}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-sage/60 bg-pale-mint px-3 py-1 text-xs font-semibold text-charcoal">
                  {SAMPLE_TICKET.status}
                </span>
              </div>

              <div className="mt-5 rounded-2xl bg-cream/70 p-4">
                <p className="text-sm font-medium text-charcoal">
                  &ldquo;{SAMPLE_TICKET.title}&rdquo;
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-charcoal">
                    <FeatureIcon name="spark" className="h-3.5 w-3.5 text-sage-deep" />
                    {SAMPLE_TICKET.category}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-charcoal-muted">
                    Priority: {SAMPLE_TICKET.priority}
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <div className="flex items-center justify-between text-xs text-charcoal-muted">
                  <span>{SAMPLE_TICKET.assignedTo}</span>
                  <span className="font-medium text-charcoal">{SAMPLE_TICKET.eta}</span>
                </div>

                <ol className="mt-4 space-y-3">
                  {SAMPLE_TICKET.timeline.map((step) => (
                    <li key={step.label} className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                          step.completed
                            ? "border-sage bg-pale-mint text-charcoal"
                            : "border-light-grey bg-ivory text-charcoal-subtle"
                        }`}
                      >
                        {step.completed ? (
                          <FeatureIcon name="check" className="h-3 w-3" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-charcoal-subtle/40" />
                        )}
                      </span>
                      <div className="flex flex-1 items-baseline justify-between gap-2">
                        <span
                          className={`text-xs ${
                            step.current
                              ? "font-semibold text-charcoal"
                              : step.completed
                                ? "font-medium text-charcoal-muted"
                                : "text-charcoal-subtle"
                          }`}
                        >
                          {step.label}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-charcoal-subtle">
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
    </section>
  );
}
