import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { FEATURE_ITEMS } from "@/data/landing-content";

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="scroll-mt-20 border-b-2 border-ink bg-white py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Core Capabilities"
          title="Purpose-built tools for modern facility teams"
          description="Every feature removes friction for occupants while giving operations teams structured triage, real-time status tracking, and actionable analytics."
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {FEATURE_ITEMS.map((feature, idx) => {
            const isNeonHeader = idx % 2 === 0;
            return (
              <article
                key={feature.id}
                className="flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_12px_30px_-20px_rgba(17,17,17,0.16)]"
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink px-5 py-4 sm:px-7 sm:py-5 ${
                    isNeonHeader ? "bg-neon" : "bg-cobalt"
                  }`}
                >
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-ink bg-white text-cobalt shadow-2xs">
                    <FeatureIcon name={feature.icon} className="h-6 w-6" />
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-bold ${
                      isNeonHeader
                        ? "border-cobalt bg-cobalt text-white"
                        : "border-ink bg-neon text-ink"
                    }`}
                  >
                    {feature.badge}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
                  <div>
                    <h3 className="text-xl font-bold tracking-tight text-ink">
                      {feature.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                      {feature.description}
                    </p>
                  </div>

                  <ul className="mt-6 space-y-2.5 border-t border-neutral-grey pt-5">
                    {feature.highlights.map((highlight) => (
                      <li
                        key={highlight}
                        className="flex items-center gap-2.5 text-sm font-medium text-ink"
                      >
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cobalt-soft text-cobalt">
                          <FeatureIcon name="check" className="h-3.5 w-3.5" />
                        </span>
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
