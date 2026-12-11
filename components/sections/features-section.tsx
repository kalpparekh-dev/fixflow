import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { FEATURE_ITEMS } from "@/data/landing-content";

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="border-y border-light-grey bg-cream/75 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Core Capabilities"
          title="Purpose-built tools for modern facility teams"
          description="Every feature removes friction for occupants while giving operations teams structured triage, real-time status tracking, and actionable analytics."
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {FEATURE_ITEMS.map((feature) => (
            <article
              key={feature.id}
              className="flex flex-col justify-between rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.1)]"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-sage/50 bg-pale-mint text-charcoal">
                    <FeatureIcon name={feature.icon} className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-ivory px-3 py-1 text-xs font-medium text-charcoal-muted">
                    {feature.badge}
                  </span>
                </div>

                <h3 className="mt-6 text-xl font-semibold tracking-tight text-charcoal">
                  {feature.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-charcoal-muted sm:text-base">
                  {feature.description}
                </p>
              </div>

              <ul className="mt-6 space-y-2.5 border-t border-light-grey pt-5">
                {feature.highlights.map((highlight) => (
                  <li
                    key={highlight}
                    className="flex items-center gap-2.5 text-sm text-charcoal"
                  >
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pale-mint text-charcoal">
                      <FeatureIcon name="check" className="h-3.5 w-3.5" />
                    </span>
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
