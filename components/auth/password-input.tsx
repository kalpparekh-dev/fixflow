"use client";

import { useState } from "react";

interface PasswordInputProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  hint?: string;
}

export function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete = "current-password",
  placeholder = "Enter password",
  required = true,
  disabled = false,
  hint,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-ink"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="block w-full rounded-xl border border-neutral-grey bg-white px-3.5 py-2.5 pr-16 text-sm text-ink placeholder:text-muted/70 transition-colors focus:border-cobalt focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          disabled={disabled}
          className="absolute inset-y-1.5 right-1.5 inline-flex items-center rounded-lg px-2.5 text-xs font-semibold text-muted transition-colors hover:bg-cobalt-soft hover:text-cobalt focus-visible:outline-2 focus-visible:outline-cobalt"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {hint && (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}
