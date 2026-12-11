"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const authErrorParam = searchParams.get("auth_error");

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (authErrorParam === "reset_link_invalid") {
      return "Your password reset link is invalid or has expired. Request a new reset link below.";
    }
    return null;
  });
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitted(false);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/confirm?next=/reset-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        { redirectTo }
      );

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSubmitted(true);
    } catch {
      setErrorMessage("Unable to send reset instructions right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {errorMessage && <AuthAlert variant="error" message={errorMessage} />}

      {submitted && (
        <AuthAlert
          variant="success"
          message="If an account matches that email address, a password reset link has been sent. Open the link from your inbox to set a new password."
        />
      )}

      <div>
        <label
          htmlFor="forgot-email"
          className="block text-sm font-medium text-charcoal"
        >
          Account email
        </label>
        <input
          id="forgot-email"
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
        className="w-full rounded-full bg-charcoal px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Sending reset link..." : "Send password reset link"}
      </button>

      <p className="border-t border-light-grey pt-5 text-center text-sm text-charcoal-muted">
        Remembered your password?{" "}
        <Link
          href="/login"
          className="font-semibold text-charcoal underline decoration-sage underline-offset-4 hover:text-sage-deep"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
