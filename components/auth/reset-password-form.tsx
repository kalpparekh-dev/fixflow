"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthAlert } from "@/components/auth/auth-alert";
import { PasswordInput } from "@/components/auth/password-input";
import { createClient } from "@/lib/supabase/client";

interface ResetPasswordFormProps {
  hasSession: boolean;
  email: string | null;
}

export function ResetPasswordForm({
  hasSession,
  email,
}: ResetPasswordFormProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!hasSession) {
    return (
      <div className="space-y-5">
        <AuthAlert
          variant="info"
          message="A verified password recovery session is required to reset your password. Please open the link from your reset email or request a new one."
        />
        <Link
          href="/forgot-password"
          className="inline-flex w-full items-center justify-center rounded-full bg-cobalt px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cobalt-hover"
        >
          Request a new reset link
        </Link>
        <p className="text-center text-sm text-muted">
          <Link
            href="/login"
            className="font-semibold text-cobalt underline decoration-cobalt-border underline-offset-4 hover:text-cobalt-hover"
          >
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (password.length < 8) {
      setErrorMessage("New password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setSuccess(true);
      router.push("/onboarding");
      router.refresh();
    } catch {
      setErrorMessage("Unable to update password right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {email && (
        <div className="rounded-2xl border border-cobalt-border bg-cobalt-soft px-4 py-3 text-xs text-ink">
          Updating password for <strong className="font-bold text-cobalt">{email}</strong>
        </div>
      )}

      {errorMessage && <AuthAlert variant="error" message={errorMessage} />}
      {success && (
        <AuthAlert
          variant="success"
          message="Password updated successfully. Redirecting..."
        />
      )}

      <PasswordInput
        id="reset-new-password"
        name="password"
        label="New password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        disabled={loading || success}
        hint="Use at least 8 characters."
      />

      <PasswordInput
        id="reset-confirm-password"
        name="confirmPassword"
        label="Confirm new password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        placeholder="Re-enter new password"
        disabled={loading || success}
      />

      <button
        type="submit"
        disabled={loading || success}
        className="w-full rounded-full bg-cobalt px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-cobalt-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Updating password..." : "Update password"}
      </button>
    </form>
  );
}
