interface AuthAlertProps {
  variant: "error" | "success" | "info";
  message: string;
}

const VARIANT_CLASSES: Record<AuthAlertProps["variant"], string> = {
  error: "border-error-border bg-error-soft text-error-ink",
  success: "border-cobalt-border bg-cobalt-soft text-cobalt",
  info: "border-ink/25 bg-neon-soft text-ink",
};

export function AuthAlert({ variant, message }: AuthAlertProps) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live="polite"
      className={`rounded-2xl border px-4 py-3 text-sm leading-relaxed ${VARIANT_CLASSES[variant]}`}
    >
      {message}
    </div>
  );
}
