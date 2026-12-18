"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CloseIcon, FixFlowMark, MenuIcon } from "@/components/icons";
import { NAV_LINKS } from "@/data/landing-content";

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-18 max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          href="#top"
          onClick={() => setMobileOpen(false)}
          className="flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
        >
          <FixFlowMark className="h-9 w-9 shrink-0" />
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-ink">
              FixFlow
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 lg:flex xl:gap-8"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-md px-1 py-0.5 text-sm font-semibold whitespace-nowrap text-ink underline-offset-4 transition-colors hover:text-cobalt hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2.5 lg:gap-3">
          <div className="hidden items-center gap-2.5 sm:flex lg:gap-3">
            <Link
              href="/login"
              className="rounded-full border border-ink bg-white px-4 py-2 text-sm font-semibold whitespace-nowrap text-ink transition-colors hover:bg-neon focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-cobalt px-4.5 py-2 text-sm font-semibold whitespace-nowrap text-white shadow-xs transition-colors hover:bg-cobalt-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Get Started
            </Link>
          </div>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink bg-white text-ink transition-colors hover:bg-neon focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt lg:hidden"
          >
            {mobileOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="border-t border-neutral-grey bg-surface-grey px-4 py-5 sm:px-6 lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-ink underline-offset-4 transition-colors hover:bg-white hover:text-cobalt hover:underline focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
              >
                {item.label}
              </a>
            ))}
            <div className="mt-3 flex flex-col gap-2.5 border-t border-neutral-grey pt-4 sm:hidden">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-full border border-ink bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink transition-colors hover:bg-neon focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                onClick={() => setMobileOpen(false)}
                className="rounded-full bg-cobalt px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-cobalt-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Get Started
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
