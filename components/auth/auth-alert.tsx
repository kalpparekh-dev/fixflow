interface AuthAlertProps {
  variant: "error" | "success" | "info";
  message: string;
}

const VARIANT_CLASSES: Record<AuthAlertProps["variant"], string> = {
  error: "border-[#E6C5C5] bg-[#FBF4F4] text-[#7A2727]",
  success: "border-sage bg-pale-mint/80 text-charcoal",
  info: "border-light-grey bg-cream/85 text-charcoal",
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
