import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { PROBLEM_ITEMS } from "@/data/landing-content";

export function ProblemSection() {
  return (
    <section
      id="problem"
      className="scroll-mt-20 border-b border-neutral-grey bg-white py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <SectionHeader
            eyebrow="The Maintenance Problem"
            title="Why facility repairs stall before work even begins"
            description="Most campuses, hostels, residential societies, and offices still coordinate repairs through informal chats and disconnected registers—leaving everyone guessing."
          />

          <div className="rounded-2xl border-2 border-ink bg-neon px-5 py-4 shadow-xs lg:max-w-xs">
            <p className="text-xs font-bold tracking-wider text-cobalt uppercase">
              The Core Bottleneck
            </p>
            <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink">
              Without structured intake and live ownership, small faults turn
              into costly escalations and repeated complaints.
            </p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {PROBLEM_ITEMS.map((item, idx) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border-2 border-ink bg-surface-grey p-6 shadow-[0_10px_28px_-20px_rgba(17,17,17,0.16)] sm:p-7"
            >
              <div>
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${
                    idx % 2 === 0
                      ? "border-cobalt bg-cobalt text-white"
                      : "border-ink bg-neon text-ink"
                  }`}
                >
                  <FeatureIcon name={item.icon} className="h-5 w-5" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-base">
                  {item.description}
                </p>
              </div>

              <div className="mt-6 border-t border-neutral-grey pt-4">
                <span className="text-xs font-medium text-muted">
                  Operational impact:{" "}
                  <strong className="font-bold text-cobalt">
                    {item.impact}
                  </strong>
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
