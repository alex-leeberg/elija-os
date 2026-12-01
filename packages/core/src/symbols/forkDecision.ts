/**
 * forkDecision.ts — when does editing a symbol require forking the set?
 *
 * Community and official sets are global assets: several tenants can have the
 * same set activated at once. So the moment a tenant edits a symbol inside a
 * set they do not own, the write must land on a private copy instead of
 * mutating everyone else's artwork.
 *
 * Pure logic on purpose — the server calls this before any storage or DB
 * write, and the rule is privacy-critical enough to be tested rather than
 * eyeballed.
 */

export type SymbolSetVisibility = "official" | "community" | "private";

export type ForkDecisionInput = {
  /** Family that owns the set row. */
  setFamilyId: string;
  /** Family of the caller performing the edit. */
  callerFamilyId: string;
  visibility: SymbolSetVisibility;
};

/**
 * True when the caller must get a private fork before the write is applied.
 *
 * Own sets are always writable in place, whatever their visibility — a family
 * publishing a set keeps editing it, and those edits are intentional.
 */
export function needsFork(input: ForkDecisionInput): boolean {
  return input.setFamilyId !== input.callerFamilyId;
}

/** Name for the forked copy: `Metacom` → `Metacom (Kopie)`, idempotent-ish. */
export function forkName(sourceName: string, suffix = "Kopie"): string {
  const trimmed = sourceName.trim();
  const marker = `(${suffix})`;
  if (trimmed.endsWith(marker)) return `${trimmed.slice(0, -marker.length).trim()} ${marker} 2`;
  return `${trimmed} ${marker}`.slice(0, 120);
}

/**
 * Name for a set installed from the Theme Store. An install is a gift to a
 * specific child, so it reads like one: `Klar by ElijaOS für Elija`.
 * Without a child profile we stay warm but generic instead of leaking a
 * technical "(Kopie)".
 */
export function installedSetName(
  sourceName: string,
  childName?: string | null,
  locale: string = "de",
  copyIndex = 0,
): string {
  const lang = locale.trim().toLowerCase().split("-")[0];
  const child = childName?.trim();
  const forWord = lang === "en" ? "for" : "für";
  const fallback = lang === "en" ? "your child" : "dein Kind";
  const base = `${sourceName.trim()} ${forWord} ${child && child.length > 0 ? child : fallback}`;
  const suffixed = copyIndex > 1 ? `${base} ${copyIndex}` : base;
  return suffixed.slice(0, 120);
}
