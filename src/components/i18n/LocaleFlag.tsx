/**
 * Circular flag badges for the language switcher and the hint pill.
 *
 * Inline SVG (no emoji) so the flags render identically on Android, iOS and
 * desktop, and always keep their perfect circle.
 */
import type { SupportedLocale } from "@/i18n";
import { cn } from "@/lib/utils";

export function LocaleFlag({
  locale,
  className,
}: {
  locale: SupportedLocale;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-block h-6 w-6 shrink-0 overflow-hidden rounded-full ring-1 ring-black/10",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-full w-full">
        <defs>
          <clipPath id={`locale-flag-clip-${locale}`}>
            <circle cx="12" cy="12" r="12" />
          </clipPath>
        </defs>
        <g clipPath={`url(#locale-flag-clip-${locale})`}>
          {locale === "de" ? (
            <>
              <rect width="24" height="8" fill="#000000" />
              <rect y="8" width="24" height="8" fill="#DD0000" />
              <rect y="16" width="24" height="8" fill="#FFCE00" />
            </>
          ) : (
            <>
              <rect width="24" height="24" fill="#012169" />
              <path d="M0 0 L24 24 M24 0 L0 24" stroke="#FFFFFF" strokeWidth="5" />
              <path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" strokeWidth="2.5" />
              <path d="M12 0 V24 M0 12 H24" stroke="#FFFFFF" strokeWidth="8" />
              <path d="M12 0 V24 M0 12 H24" stroke="#C8102E" strokeWidth="4.5" />
            </>
          )}
        </g>
      </svg>
    </span>
  );
}

/** Language names shown in their own language, Apple-style. */
export const LOCALE_NATIVE_NAME: Record<SupportedLocale, string> = {
  de: "Deutsch",
  en: "English",
};
