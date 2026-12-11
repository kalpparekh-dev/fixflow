import Link from "next/link";
import type { ReactNode } from "react";
import { FixFlowMark } from "@/components/icons";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  maxWidth?: "md" | "2xl";
}

export function AuthShell({
  title,
  subtitle,
  children,
  maxWidth = "md",
}: AuthShellProps) {
  const containerWidth = maxWidth === "2xl" ? "max-w-2xl" : "max-w-md";

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
      <header className="border-b border-light-grey bg-ivory/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sage"
          >
            <FixFlowMark className="h-8 w-8 shrink-0" />
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-semibold tracking-tight text-charcoal">
                FixFlow
              </span>
              <span className="hidden text-xs text-charcoal-subtle sm:inline">
                Report it. Track it. Fix it.
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="rounded-full border border-light-grey bg-white px-4 py-1.5 text-xs font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 sm:text-sm"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className={`w-full ${containerWidth}`}>
          <div className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_14px_36px_-22px_rgba(35,40,36,0.12)] sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight text-charcoal sm:text-[1.7rem]">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-charcoal-muted">
                {subtitle}
              </p>
            </div>
            {children}
          </div>
        </div>
      </main>

      <footer className="border-t border-light-grey bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-charcoal-subtle sm:flex-row sm:px-6 lg:px-8">
          <span>FixFlow · Smart Complaint &amp; Maintenance Platform</span>
          <span>Report it. Track it. Fix it.</span>
        </div>
      </footer>
    </div>
  );
}
