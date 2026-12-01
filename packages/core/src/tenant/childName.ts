/**
 * Elija OS ships as a SaaS product: every UI string about *the child* must
 * render the current tenant's child name, never the founder's son. These are
 * the pure pieces — resolution of the display name and the two possessive
 * grammars (German genitive, English apostrophe-s) that let a single i18n key
 * work for "Elijas iPad" and "Lukas' iPad" alike.
 *
 * The brand name "Elija OS" is a separate concept and is never derived from
 * these helpers.
 */

/** Fallback used only when a tenant has no child profile row yet. */
export const DEFAULT_CHILD_NAME = "Elija";

export function resolveChildName(displayName?: string | null): string {
  const trimmed = displayName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_CHILD_NAME;
}

/** First name only — profiles sometimes store "Elija Besuch". */
export function childFirstName(displayName?: string | null): string {
  return resolveChildName(displayName).split(/\s+/)[0] ?? DEFAULT_CHILD_NAME;
}

const SIBILANT = /[sßxzS]$/;

/**
 * Possessive form of the child's name for the given language.
 * - de: `Elija` → `Elijas`, `Lukas` → `Lukas'`
 * - en: `Elija` → `Elija's`, `Lukas` → `Lukas'`
 */
export function childNamePossessive(
  displayName?: string | null,
  language: string = "de",
): string {
  const name = childFirstName(displayName);
  const lang = language.trim().toLowerCase().split("-")[0];
  if (SIBILANT.test(name)) return `${name}'`;
  return lang === "en" ? `${name}'s` : `${name}s`;
}
