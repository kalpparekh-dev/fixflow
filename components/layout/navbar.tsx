"use client";

import { useState } from "react";
import Link from "next/link";
import { CloseIcon, FixFlowMark, MenuIcon } from "@/components/icons";
import { NAV_LINKS } from "@/data/landing-content";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-18 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="#top"
          className="flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
        >
          <FixFlowMark className="h-9 w-9 shrink-0" />
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-ink">
              FixFlow
            </span>
          </div>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-ink transition-colors hover:text-cobalt"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href="#features"
            className="rounded-full border border-ink bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-neon"
          >
            Platform Overview
          </a>
          <a
            href="#how-it-works"
            className="rounded-full bg-cobalt px-4.5 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-cobalt-hover"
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
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink bg-white text-ink transition-colors hover:bg-neon md:hidden"
        >
          {mobileOpen ? <CloseIcon /> : <MenuIcon />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-neutral-grey bg-surface-grey px-4 py-5 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-white"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-3 flex flex-col gap-2.5 border-t border-neutral-grey pt-4">
              <a
                href="#features"
                onClick={() => setMobileOpen(false)}
                className="rounded-full border border-ink bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink"
              >
                Platform Overview
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileOpen(false)}
                className="rounded-full bg-cobalt px-4 py-2.5 text-center text-sm font-semibold text-white"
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
