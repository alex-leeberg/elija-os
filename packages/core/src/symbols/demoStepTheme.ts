/**
 * demoStepTheme.ts — in the public demo, micro steps only ever show Klar.
 *
 * Micro steps go into very personal detail (underwear, toilet, shower). The
 * realistic themes cannot show those safely to anonymous visitors, so in the
 * demo every step resolves to the Klar theme, whatever theme is active.
 * Normal activities follow the chosen theme; family accounts are untouched.
 */

/** Official theme name that every demo micro step is pinned to. */
export const DEMO_STEP_THEME_NAME = "Klar";

export function isDemoStepThemeName(name: string | null | undefined): boolean {
  return (name ?? "").trim().toLowerCase() === DEMO_STEP_THEME_NAME.toLowerCase();
}

/**
 * Which set may supply a picture for this concept?
 * Returns the chosen set for everything except demo steps, which get Klar
 * (or `null` = no picture at all, never a fallback to another theme).
 */
export function stepThemeSetFor(input: {
  isDemo: boolean;
  isStep: boolean;
  chosenSetId: string | null;
  klarSetId: string | null;
}): string | null {
  if (input.isDemo && input.isStep) return input.klarSetId;
  return input.chosenSetId;
}

/**
 * May an asset from `assetSetId` be shown for this concept?
 * Demo steps only accept Klar artwork.
 */
export function demoStepAssetAllowed(input: {
  isDemo: boolean;
  isStep: boolean;
  assetSetId: string | null;
  klarSetId: string | null;
}): boolean {
  if (!input.isDemo || !input.isStep) return true;
  return Boolean(input.klarSetId) && input.assetSetId === input.klarSetId;
}
