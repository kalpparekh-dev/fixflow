import Link from "next/link";
import { FixFlowMark } from "@/components/icons";
import { FACILITY_TYPES, NAV_LINKS } from "@/data/landing-content";

export function Footer() {
  return (
    <footer className="border-t-2 border-ink bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10 md:grid-cols-12">
          <div className="sm:col-span-2 md:col-span-4">
            <Link
              href="#top"
              className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
            >
              <FixFlowMark className="h-9 w-9" />
              <span className="text-lg font-bold tracking-tight text-ink">
                FixFlow
              </span>
            </Link>
            <p className="mt-3 block w-fit rounded-full border border-ink bg-neon px-3 py-0.5 text-xs font-bold text-ink">
              Report it. Track it. Fix it.
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              A centralized complaint and maintenance management platform built
              to give facilities crisp, structured operations across web and
              mobile.
            </p>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-xs font-bold tracking-wider text-cobalt uppercase">
              Platform
            </h2>
            <ul className="mt-4 space-y-2.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="rounded-md px-0.5 py-0.5 text-sm font-medium text-ink underline-offset-4 transition-colors hover:text-cobalt hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <h2 className="text-xs font-bold tracking-wider text-cobalt uppercase">
              Account
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  href="/login"
                  className="rounded-md px-0.5 py-0.5 text-sm font-medium text-ink underline-offset-4 transition-colors hover:text-cobalt hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
                >
                  Sign In
                </Link>
              </li>
              <li>
                <Link
                  href="/signup"
                  className="rounded-md px-0.5 py-0.5 text-sm font-medium text-ink underline-offset-4 transition-colors hover:text-cobalt hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
                >
                  Get Started
                </Link>
              </li>
            </ul>
          </div>

          <div className="sm:col-span-2 md:col-span-3">
            <h2 className="text-xs font-bold tracking-wider text-cobalt uppercase">
              Designed For
            </h2>
            <ul className="mt-4 space-y-2.5">
              {FACILITY_TYPES.map((facility) => (
                <li key={facility} className="text-sm font-medium text-ink-soft">
                  {facility}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-neutral-grey pt-7 text-xs text-muted sm:flex-row sm:items-center">
          <p>© 2026 FixFlow. Smart Complaint &amp; Maintenance Platform.</p>
          <p>Web &amp; Mobile Architecture · Unified Operations</p>
        </div>
      </div>
    </footer>
  );
}
