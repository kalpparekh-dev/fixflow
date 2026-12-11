import Link from "next/link";
import { FixFlowMark } from "@/components/icons";
import { FACILITY_TYPES, NAV_LINKS } from "@/data/landing-content";

export function Footer() {
  return (
    <footer className="border-t border-light-grey bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link href="#top" className="inline-flex items-center gap-2.5">
              <FixFlowMark className="h-9 w-9" />
              <span className="text-lg font-semibold tracking-tight text-charcoal">
                FixFlow
              </span>
            </Link>
            <p className="mt-3 text-sm font-medium text-charcoal">
              Report it. Track it. Fix it.
            </p>
            <p className="mt-2.5 max-w-sm text-sm leading-relaxed text-charcoal-muted">
              A centralized complaint and maintenance management platform built
              to give facilities calm, structured operations across web and
              mobile.
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider text-charcoal uppercase">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-charcoal-muted transition-colors hover:text-charcoal"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold tracking-wider text-charcoal uppercase">
              Designed For
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FACILITY_TYPES.map((facility) => (
                <li key={facility} className="text-sm text-charcoal-muted">
                  {facility}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-light-grey pt-7 text-xs text-charcoal-subtle sm:flex-row sm:items-center">
          <p>© 2026 FixFlow. Smart Complaint &amp; Maintenance Platform.</p>
          <p>Web &amp; Mobile Architecture · Unified Operations</p>
        </div>
      </div>
    </footer>
  );
}
