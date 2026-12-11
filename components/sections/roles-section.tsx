import { FeatureIcon } from "@/components/icons";
import { SectionHeader } from "@/components/ui/section-header";
import { ROLE_ITEMS } from "@/data/landing-content";

export function RolesSection() {
  return (
    <section id="roles" className="bg-ivory py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Three User Roles"
          title="Designed around everyone who keeps a facility running"
          description="FixFlow connects reporters, field technicians, and facility managers on one shared source of truth across web and mobile."
          align="center"
        />

        <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {ROLE_ITEMS.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-3xl border border-light-grey bg-white p-7 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.1)]"
            >
              <div>
                <div className="flex items-center gap-3.5">
                  <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-pale-mint text-charcoal">
                    <FeatureIcon name={item.icon} className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-sage-deep uppercase">
                      {item.audience}
                    </p>
                    <h3 className="text-lg font-semibold text-charcoal">
                      {item.role}
                    </h3>
                  </div>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-charcoal-muted sm:text-base">
                  {item.summary}
                </p>
              </div>

              <ul className="mt-6 space-y-3 rounded-2xl bg-cream/65 p-4">
                {item.capabilities.map((capability) => (
                  <li
                    key={capability}
                    className="flex items-start gap-2.5 text-sm text-charcoal"
                  >
                    <span className="mt-0.5 inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-white text-charcoal">
                      <FeatureIcon name="check" className="h-3 w-3" />
                    </span>
                    <span className="leading-snug">{capability}</span>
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
