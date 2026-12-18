interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description: string;
  align?: "left" | "center";
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = "left",
}: SectionHeaderProps) {
  const alignmentClasses =
    align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl text-left";

  return (
    <div className={alignmentClasses}>
      <span className="inline-flex items-center rounded-full border border-ink bg-neon px-3.5 py-1 text-xs font-bold tracking-wide text-ink uppercase">
        {eyebrow}
      </span>
      <h2 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-base leading-relaxed text-ink-soft/85 sm:text-lg">
        {description}
      </p>
    </div>
  );
}
