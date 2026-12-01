/**
 * Pure `Accept-Language` → app locale negotiation.
 *
 * The public surface (`/`, `/science`, `/p/$slug`) renders CMS content and
 * `head()` metadata server-side, before react-i18next has booted, so the
 * locale must be derived from the request itself. Pure and dependency-free so
 * it can be unit-tested and reused in SSR.
 */

export const PUBLIC_LOCALES = ["de", "en"] as const;
export type PublicLocale = (typeof PUBLIC_LOCALES)[number];

/** German is the default: Elija OS launches on a German-speaking market. */
export const DEFAULT_PUBLIC_LOCALE: PublicLocale = "de";

export function parsePublicLocale(value: string | null | undefined): PublicLocale | null {
  if (!value) return null;
  const v = value.trim().toLowerCase().split("-")[0] ?? "";
  return (PUBLIC_LOCALES as readonly string[]).includes(v) ? (v as PublicLocale) : null;
}

/**
 * Pick the best supported locale from an `Accept-Language` header, honouring
 * quality weights. Falls back to `de` when nothing matches.
 */
export function localeFromAcceptLanguage(header: string | null | undefined): PublicLocale {
  if (!header) return DEFAULT_PUBLIC_LOCALE;
  const candidates: { locale: PublicLocale; q: number }[] = [];

  for (const part of header.split(",")) {
    const [tagRaw, ...params] = part.split(";");
    const locale = parsePublicLocale(tagRaw);
    if (!locale) continue;
    let q = 1;
    for (const param of params) {
      const [key, raw] = param.split("=");
      if (key?.trim().toLowerCase() === "q") {
        const parsed = Number.parseFloat(raw ?? "");
        if (Number.isFinite(parsed)) q = parsed;
      }
    }
    if (q <= 0) continue;
    candidates.push({ locale, q });
  }

  if (candidates.length === 0) return DEFAULT_PUBLIC_LOCALE;
  candidates.sort((a, b) => b.q - a.q);
  return candidates[0]!.locale;
}

/**
 * German-first delivery, cemented on purpose.
 *
 * Every public page is served in German unless an explicit `?lang=` says
 * otherwise. `Accept-Language` is deliberately NOT consulted here: the browser
 * header used to decide the server render while the client app always booted in
 * German, which produced half-German/half-English pages nobody could switch.
 * Detection still happens — but only as the discreet flag pill, after the first
 * paint, and only a real choice ever changes the language.
 *
 * Do not reintroduce header-based negotiation without an explicit request.
 */
export function resolvePublicLocale(input: {
  acceptLanguage?: string | null;
  explicit?: string | null;
}): PublicLocale {
  return parsePublicLocale(input.explicit) ?? DEFAULT_PUBLIC_LOCALE;
}
