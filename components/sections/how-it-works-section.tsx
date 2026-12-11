import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { WORKFLOW_STEPS } from "@/data/landing-content";

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-ivory py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="How It Works"
          title="One structured flow from complaint to closure"
          description="FixFlow guides every maintenance request through four clear stages so nothing gets lost between intake, triage, repair, and verification."
          align="center"
        />

        <div className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((step) => (
            <article
              key={step.stepNumber}
              className="flex flex-col justify-between rounded-2xl border border-light-grey bg-white p-6 shadow-[0_8px_24px_-16px_rgba(35,40,36,0.08)]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-pale-mint text-charcoal">
                    <FeatureIcon name={step.icon} className="h-5 w-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-sage-deep">
                    STEP {step.stepNumber}
                  </span>
                </div>

                <h3 className="mt-5 text-lg font-semibold text-charcoal">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-charcoal-muted">
                  {step.description}
                </p>
              </div>

              <div className="mt-6 pt-4">
                <span className="inline-flex rounded-full bg-cream px-3 py-1 text-xs font-medium text-charcoal">
                  {step.detail}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
