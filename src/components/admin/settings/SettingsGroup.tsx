import { cn } from "@/lib/utils";

/**
 * iOS-style grouped list container. Children are `<SettingsRow/>`s
 * stacked vertically and divided by hairlines.
 */
export function SettingsGroup({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2", className)}>
      {title ? (
        <h3 className="px-4 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border/60">
        {children}
      </div>
    </section>
  );
}
