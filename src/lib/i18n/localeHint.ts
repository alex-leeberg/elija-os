/**
 * Pure logic for the language-hint pill and for deciding which locale wins.
 *
 * German is the launch-market default, so a visitor whose device is set to
 * another supported language never gets auto-switched — instead they get a
 * discreet flag pill that points at the language row in settings. The pill is
 * a one-shot: any explicit choice (or a dismissal) silences it forever.
 *
 * Locale precedence is deliberately local-first: the public sandbox is reset
 * regularly, so a profile row must never be able to flip a language the parent
 * explicitly picked on this device.
 */
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, setLocale, type SupportedLocale } from "@/i18n";

/** Written ONLY by an explicit user choice — never by language detection. */
export const LOCALE_CHOICE_KEY = "lovable.localeChoice";
/** Written when the pill is dismissed without choosing. */
export const LOCALE_HINT_DISMISSED_KEY = "lovable.localeHintDismissed";

export function normalizeLocale(value: string | null | undefined): SupportedLocale | null {
  const v = value?.trim().toLowerCase().split("-")[0] ?? "";
  return (SUPPORTED_LOCALES as readonly string[]).includes(v) ? (v as SupportedLocale) : null;
}

/**
 * Which locale should the app run in: an explicit device choice beats the
 * stored profile value, which beats the live language, which beats German.
 */
export function pickEffectiveLocale(input: {
  explicit?: string | null;
  profile?: string | null;
  current?: string | null;
}): SupportedLocale {
  return (
    normalizeLocale(input.explicit) ??
    normalizeLocale(input.profile) ??
    normalizeLocale(input.current) ??
    DEFAULT_LOCALE
  );
}

/**
 * Show the pill only when the device asks for a supported language that the
 * app is NOT currently running in, and the parent has neither chosen nor
 * dismissed. Returns the locale to suggest, or `null` for "stay quiet".
 */
export function suggestLocaleHint(input: {
  navigatorLanguages?: readonly string[] | null;
  activeLocale: string;
  explicitChoice?: string | null;
  dismissed?: boolean;
}): SupportedLocale | null {
  if (input.dismissed) return null;
  if (normalizeLocale(input.explicitChoice)) return null;
  const active = normalizeLocale(input.activeLocale) ?? DEFAULT_LOCALE;
  for (const raw of input.navigatorLanguages ?? []) {
    const locale = normalizeLocale(raw);
    if (!locale) continue;
    return locale === active ? null : locale;
  }
  return null;
}

/**
 * Public pages are server-rendered in GERMAN unless `?lang=` says otherwise, so
 * a parent who explicitly picked English would otherwise get German HTML.
 * Returns the locale the page must be re-requested in, or `null` when the
 * server already rendered the right one (or there is no explicit choice).
 */
export function localeSearchCorrection(input: {
  serverLocale: string;
  explicitChoice?: string | null;
}): SupportedLocale | null {
  const explicit = normalizeLocale(input.explicitChoice);
  if (!explicit) return null;
  const server = normalizeLocale(input.serverLocale) ?? DEFAULT_LOCALE;
  return explicit === server ? null : explicit;
}

/**
 * A shared `/features?lang=en` link renders English HTML, but the client i18n
 * layer still boots German — which would mix both languages on one page. This
 * returns the locale the client chrome must adopt (no reload, no explicit
 * choice written: the link decides this view only), or `null` when the URL says
 * nothing or the app already runs in that language.
 */
export function adoptSearchLocale(input: {
  searchLang?: string | null;
  activeLocale: string;
}): SupportedLocale | null {
  const wanted = normalizeLocale(input.searchLang);
  if (!wanted) return null;
  const active = normalizeLocale(input.activeLocale) ?? DEFAULT_LOCALE;
  return wanted === active ? null : wanted;
}

/**
 * The other direction: a public page served in German must also SHOW German
 * chrome. Without an explicit choice and without `?lang=`, whatever the server
 * rendered decides — otherwise a language adopted earlier (an English link, a
 * profile row) leaves German text next to English buttons.
 *
 * Returns the locale the client must adopt for this view, or `null` when nothing
 * has to change.
 */
export function alignClientToServerLocale(input: {
  serverLocale: string;
  searchLang?: string | null;
  explicitChoice?: string | null;
  activeLocale: string;
}): SupportedLocale | null {
  if (normalizeLocale(input.explicitChoice)) return null;
  if (normalizeLocale(input.searchLang)) return null;
  const server = normalizeLocale(input.serverLocale) ?? DEFAULT_LOCALE;
  const active = normalizeLocale(input.activeLocale) ?? DEFAULT_LOCALE;
  return server === active ? null : server;
}

/**
 * `hreflang` alternates for a public page that serves both languages from one
 * path. German is `x-default` (launch market), and German uses the bare URL (its canonical) and
 * other locales get an explicit `?lang=` URL.
 */
export function localeAlternateLinks(url: string): Array<{
  rel: "alternate";
  hrefLang: string;
  href: string;
}> {
  const join = (locale: SupportedLocale) =>
    `${url}${url.includes("?") ? "&" : "?"}lang=${locale}`;
  return [
    ...SUPPORTED_LOCALES.map((locale) => ({
      rel: "alternate" as const,
      hrefLang: locale,
      href: locale === "de" ? url : join(locale),
    })),
    // x-default matches the self-canonical of the German page: the bare URL,
    // without a `lang` parameter, so Google gets one consistent signal.
    { rel: "alternate" as const, hrefLang: "x-default", href: url },
  ];
}

/* ── Browser-only helpers: ONE writer for both storage keys ───────────────── */

export function readLocaleChoice(): SupportedLocale | null {
  if (typeof window === "undefined") return null;
  try {
    return normalizeLocale(window.localStorage.getItem(LOCALE_CHOICE_KEY));
  } catch {
    return null;
  }
}

export function isLocaleHintDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(LOCALE_HINT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissLocaleHint(): void {
  try {
    window.localStorage.setItem(LOCALE_HINT_DISMISSED_KEY, "1");
  } catch {
    /* noop */
  }
}

/**
 * The single entry point for "the parent picked a language": writes the
 * explicit-choice key, silences the hint for good, and flips i18next (which
 * owns its own detector key) so the two can never drift apart.
 */
export function applyLocaleChoice(locale: SupportedLocale): void {
  try {
    window.localStorage.setItem(LOCALE_CHOICE_KEY, locale);
  } catch {
    /* noop */
  }
  dismissLocaleHint();
  setLocale(locale);
}

