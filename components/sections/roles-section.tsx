import { FeatureIcon } from "@/components/icons";
import { ROLE_ITEMS } from "@/data/landing-content";

export function RolesSection() {
  const roleThemes = [
    {
      headerBg: "bg-cobalt",
      eyebrowText: "text-neon",
      roleText: "text-white",
      listBg: "border-cobalt-border bg-cobalt-soft",
      checkClass: "bg-cobalt text-white",
    },
    {
      headerBg: "bg-white",
      eyebrowText: "text-cobalt",
      roleText: "text-ink",
      listBg: "border-neutral-grey bg-surface-grey",
      checkClass: "bg-ink text-neon",
    },
    {
      headerBg: "bg-ink-soft",
      eyebrowText: "text-neon",
      roleText: "text-white",
      listBg: "border-cobalt-border bg-cobalt-soft",
      checkClass: "bg-cobalt text-white",
    },
  ] as const;

  return (
    <section id="roles" className="scroll-mt-20 bg-neon py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center rounded-full border border-ink bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-ink uppercase">
            Three User Roles
          </span>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Designed around everyone who keeps a facility running
          </h2>
          <p className="mt-4 text-base font-medium leading-relaxed text-ink-soft sm:text-lg">
            FixFlow connects reporters, field technicians, and facility managers
            on one shared source of truth across web and mobile.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {ROLE_ITEMS.map((item, idx) => {
            const theme = roleThemes[idx % roleThemes.length];
            const isThirdCard = idx === 2;
            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_14px_34px_-20px_rgba(17,17,17,0.22)] ${
                  isThirdCard ? "md:col-span-2 lg:col-span-1" : ""
                }`}
              >
                <div className={`flex items-center gap-3.5 border-b-2 border-ink px-5 py-4 sm:px-7 sm:py-5 ${theme.headerBg}`}>
                  <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-ink bg-white text-cobalt shadow-2xs">
                    <FeatureIcon name={item.icon} className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-bold tracking-wide uppercase ${theme.eyebrowText}`}>
                      {item.audience}
                    </p>
                    <h3 className={`text-lg font-bold ${theme.roleText}`}>
                      {item.role}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
                  <p className="text-sm leading-relaxed text-muted sm:text-base">
                    {item.summary}
                  </p>

                  <ul className={`mt-6 space-y-3 rounded-2xl border p-4 ${theme.listBg}`}>
                    {item.capabilities.map((capability) => (
                      <li
                        key={capability}
                        className="flex items-start gap-2.5 text-sm font-medium text-ink"
                      >
                        <span className={`mt-0.5 inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full ${theme.checkClass}`}>
                          <FeatureIcon name="check" className="h-3 w-3" />
                        </span>
                        <span className="leading-snug">{capability}</span>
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
