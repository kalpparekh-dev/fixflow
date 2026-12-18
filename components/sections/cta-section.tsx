import Link from "next/link";
import { ArrowRightIcon } from "@/components/icons";

export function CtaSection() {
  return (
    <section
      aria-labelledby="landing-cta-heading"
      className="border-t-2 border-ink bg-surface-grey py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl border-2 border-ink bg-cobalt p-6 shadow-[0_18px_40px_-20px_rgba(17,17,17,0.28)] sm:p-10 lg:p-14">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full border border-ink bg-neon px-3.5 py-1 text-xs font-bold tracking-wide text-ink uppercase">
                Start Your Workspace
              </span>
              <h2
                id="landing-cta-heading"
                className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl"
              >
                Ready to bring every maintenance request under control?
              </h2>
              <p className="mt-4 text-base font-medium leading-relaxed text-white/90 sm:text-lg">
                Create your organization and bring reporters, technicians, and
                administrators together in one workspace.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0 lg:flex-col xl:flex-row">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-neon px-6 py-3.5 text-sm font-bold text-ink shadow-xs transition-colors hover:bg-neon-hover whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white"
              >
                Create Your Organization
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-full border-2 border-white bg-cobalt px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white hover:text-cobalt whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-neon"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
