import { cn } from "@/lib/utils";

/**
 * iOS-style grouped list container. Children are `<SettingsRow/>`s
 * stacked vertically and divided by hairlines.
 *
 * Surface: `glass-slate` per `docs/DESIGN_SYSTEM.md` § 5 — never a flat
 * `bg-card` box. Layout (stacking + hairlines) is unchanged.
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
        <h3 className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h3>
      ) : null}
      <div className="settings-card-surface overflow-hidden rounded-3xl divide-y divide-slate-300/50">
        {children}
      </div>
    </section>
  );
}
