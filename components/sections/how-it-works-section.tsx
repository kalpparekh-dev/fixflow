import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { WORKFLOW_STEPS } from "@/data/landing-content";

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 border-b border-neutral-grey bg-surface-grey py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="How It Works"
          title="One structured flow from complaint to closure"
          description="FixFlow guides every maintenance request through four clear stages so nothing gets lost between intake, triage, repair, and verification."
          align="center"
        />

        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((step, idx) => {
            const isCobalt = idx % 2 === 0;
            return (
              <article
                key={step.stepNumber}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-[0_10px_28px_-20px_rgba(17,17,17,0.16)]"
              >
                <div
                  className={`flex items-center justify-between border-b-2 border-ink px-6 py-4 ${
                    isCobalt ? "bg-cobalt" : "bg-neon"
                  }`}
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink bg-white text-cobalt shadow-2xs">
                    <FeatureIcon name={step.icon} className="h-5 w-5" />
                  </span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      isCobalt ? "text-neon" : "text-ink"
                    }`}
                  >
                    STEP {step.stepNumber}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <h3 className="text-lg font-bold text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-muted">
                      {step.description}
                    </p>
                  </div>

                  <div className="mt-6 pt-3">
                    <span className="inline-flex rounded-full border border-cobalt-border bg-cobalt-soft px-3 py-1 text-xs font-semibold text-cobalt">
                      {step.detail}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
