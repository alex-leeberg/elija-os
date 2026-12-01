/**
 * `<PremiumTag>` — the single visual marker for "this is premium AI".
 *
 * Sky blue is reserved for premium AI throughout the app; free,
 * rule-based features stay neutral slate. Never hand-roll a sky-blue
 * chip in feature code — use this so the language stays consistent.
 */
import { cn } from "@/lib/utils";
import { STATIC_BRAND_LOGO_URL } from "@/lib/branding/useBrandLogo";

export function PremiumTag({
  label,
  priceFish,
  priceSuffix,
  className,
}: {
  label: string;
  /** When set, appends the fixed price, e.g. "Premium-KI · 20 🐟". */
  priceFish?: number;
  /** Optional period suffix, e.g. "/ Monat" → "KI · 20 🐟 / Monat". */
  priceSuffix?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-100 px-2 py-0.5 text-sm font-semibold text-sky-900",
"",
        className,
      )}
    >
      <img src={STATIC_BRAND_LOGO_URL} alt="" className="h-4 w-4 rounded-md object-cover" aria-hidden />
      {label}
      {priceFish && priceFish > 0 ? (
        <span className="tabular-nums">
          · {priceFish} 🐟{priceSuffix ? ` ${priceSuffix}` : ""}
        </span>
      ) : null}
    </span>
  );
}

