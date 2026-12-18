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
    <div className="flex min-h-screen flex-col bg-surface-grey text-ink">
      <header className="border-b-2 border-ink bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
          >
            <FixFlowMark className="h-8 w-8 shrink-0" />
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-bold tracking-tight text-ink">
                FixFlow
              </span>
              <span className="hidden text-xs font-semibold text-cobalt sm:inline">
                Report it. Track it. Fix it.
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="rounded-full border border-ink bg-white px-4 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-neon sm:text-sm"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className={`w-full ${containerWidth}`}>
          <div className="overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-[0_18px_40px_-24px_rgba(17,17,17,0.22)]">
            <div className="border-b-2 border-ink bg-neon px-6 py-5 sm:px-8 sm:py-6">
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">
                {title}
              </h1>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-soft">
                {subtitle}
              </p>
            </div>
            <div className="p-6 sm:p-8">{children}</div>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-grey bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
          <span>FixFlow · Smart Complaint &amp; Maintenance Platform</span>
          <span>Report it. Track it. Fix it.</span>
        </div>
      </footer>
    </div>
  );
}
