"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { sanitizeNextPath } from "@/lib/invites/link";
import { createClient } from "@/lib/supabase/client";

export function VerifyEmailCard() {
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get("email")?.trim() ?? "";
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage("Please enter the email address you signed up with.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const emailRedirectTo = `${window.location.origin}/auth/confirm?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: { emailRedirectTo },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccessMessage(
        `A fresh verification link has been sent to ${normalizedEmail}. Check your inbox and spam folder.`
      );
    } catch {
      setErrorMessage("Unable to resend the verification email right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-sage/50 bg-pale-mint/55 p-4 text-sm leading-relaxed text-charcoal">
        <p className="font-medium">Check your inbox to activate your account.</p>
        <p className="mt-1 text-charcoal-muted">
          Click the verification link in your email to confirm your address and
          continue to organization onboarding.
        </p>
      </div>

      {errorMessage && <AuthAlert variant="error" message={errorMessage} />}
      {successMessage && <AuthAlert variant="success" message={successMessage} />}

      <form onSubmit={handleResend} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="verify-email-input"
            className="block text-sm font-medium text-charcoal"
          >
            Account email
          </label>
          <input
            id="verify-email-input"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={loading}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@organization.edu"
            className="mt-1.5 block w-full rounded-xl border border-light-grey bg-ivory/60 px-3.5 py-2.5 text-sm text-charcoal placeholder:text-charcoal-subtle/70 transition-colors focus:border-sage focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full border border-light-grey bg-ivory px-5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-sage hover:bg-pale-mint/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Sending email..." : "Resend verification email"}
        </button>
      </form>

      <div className="border-t border-light-grey pt-5 text-center text-sm text-charcoal-muted">
        Already verified?{" "}
        <Link
          href={
            nextPath !== "/onboarding"
              ? `/login?next=${encodeURIComponent(nextPath)}`
              : "/login"
          }
          className="font-semibold text-charcoal underline decoration-sage underline-offset-4 hover:text-sage-deep"
        >
          Return to sign in
        </Link>
      </div>
    </div>
  );
}
