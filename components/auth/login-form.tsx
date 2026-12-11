"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { createClient } from "@/lib/supabase/client";
import { sanitizeNextPath } from "@/lib/invites/link";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const authErrorParam = searchParams.get("auth_error");
  const statusParam = searchParams.get("status");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (authErrorParam === "verification_failed") {
      return "Your verification link is invalid or has expired. Please sign in or request a new confirmation email.";
    }
    return null;
  });
  const [needsVerification, setNeedsVerification] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setNeedsVerification(false);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("email not confirmed")) {
          setNeedsVerification(true);
          setErrorMessage(
            "Please verify your email address before signing in."
          );
        } else if (lower.includes("invalid login credentials")) {
          setErrorMessage("Invalid email or password.");
        } else {
          setErrorMessage(error.message);
        }
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {statusParam === "password_updated" && !errorMessage && (
        <AuthAlert
          variant="success"
          message="Your password has been updated. Sign in with your new password."
        />
      )}

      {errorMessage && (
        <div className="space-y-2.5">
          <AuthAlert variant="error" message={errorMessage} />
          {needsVerification && (
            <Link
              href={`/verify-email?email=${encodeURIComponent(email.trim().toLowerCase())}`}
              className="inline-flex text-xs font-semibold text-sage-deep underline underline-offset-4 hover:text-charcoal"
            >
              Resend verification email
            </Link>
          )}
        </div>
      )}

      <div>
        <label htmlFor="login-email" className="block text-sm font-medium text-charcoal">
          Work or campus email
        </label>
        <input
          id="login-email"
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

      <div>
        <PasswordInput
          id="login-password"
          name="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          disabled={loading}
        />
        <div className="mt-2 flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-charcoal-muted transition-colors hover:text-charcoal"
          >
            Forgot password?
          </Link>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-charcoal px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-charcoal/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Signing in..." : "Sign in"}
      </button>

      <p className="border-t border-light-grey pt-5 text-center text-sm text-charcoal-muted">
        New to FixFlow?{" "}
        <Link
          href={
            nextPath !== "/onboarding"
              ? `/signup?next=${encodeURIComponent(nextPath)}`
              : "/signup"
          }
          className="font-semibold text-charcoal underline decoration-sage underline-offset-4 hover:text-sage-deep"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
