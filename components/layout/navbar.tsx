"use client";

import { useState } from "react";
import Link from "next/link";
import { CloseIcon, FixFlowMark, MenuIcon } from "@/components/icons";
import { NAV_LINKS } from "@/data/landing-content";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-light-grey bg-ivory/92 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="#top"
          className="flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage"
        >
          <FixFlowMark className="h-9 w-9 shrink-0" />
          <div className="flex flex-col">
            <span className="text-lg font-semibold tracking-tight text-charcoal">
              FixFlow
            </span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-charcoal-muted transition-colors hover:text-charcoal"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href="#features"
            className="rounded-full border border-light-grey bg-white px-4 py-2 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50"
          >
            Platform Overview
          </a>
          <a
            href="#how-it-works"
            className="rounded-full bg-charcoal px-4.5 py-2 text-sm font-medium text-white transition-colors hover:bg-charcoal/90"
          >
            See Workflow
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-light-grey bg-white text-charcoal transition-colors hover:bg-cream md:hidden"
        >
          {mobileOpen ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-light-grey bg-white px-4 py-5 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:bg-cream"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-3 flex flex-col gap-2.5 border-t border-light-grey pt-4">
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="rounded-full border border-light-grey bg-ivory px-4 py-2.5 text-center text-sm font-medium text-charcoal"
              >
                Platform Overview
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileOpen(false)}
                className="rounded-full bg-charcoal px-4 py-2.5 text-center text-sm font-medium text-white"
              >
                See Workflow
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
