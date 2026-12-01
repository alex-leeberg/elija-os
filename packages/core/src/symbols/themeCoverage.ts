/**
 * themeCoverage.ts — which themes may the CHILD switch to?
 *
 * A child tapping the palette button must never land in a half-empty world:
 * if a theme has artwork for only a third of today's activities, most cards
 * fall back to a glyph and the day stops being readable. So a theme is only
 * offered when it covers at least MIN_KID_THEME_COVERAGE of today's planned
 * activities.
 *
 * Pure on purpose: the rule decides what a non-reading child sees, so it is
 * tested rather than eyeballed.
 */

/** A theme must paint at least 80% of today's activities to be offered. */
export const MIN_KID_THEME_COVERAGE = 0.8;

export type ThemeCoverageCandidate = {
  setId: string;
  name: string;
  /** Canonical concept keys this theme has artwork for. */
  coveredKeys: readonly string[];
};

export type ThemeCoverageOption = {
  setId: string;
  name: string;
  /** 0..1 share of today's activities this theme can paint. */
  coverage: number;
  /** True when the theme clears MIN_KID_THEME_COVERAGE. */
  eligible: boolean;
};

/**
 * Coverage of one theme against the day's concept keys.
 * An empty day counts as fully covered — nothing to paint, nothing to miss.
 */
export function themeCoverage(
  todayKeys: readonly string[],
  coveredKeys: readonly string[],
): number {
  const wanted = new Set(todayKeys.filter((key) => key));
  if (wanted.size === 0) return 1;
  const have = new Set(coveredKeys.filter((key) => key));
  let hits = 0;
  for (const key of wanted) if (have.has(key)) hits += 1;
  return hits / wanted.size;
}

/**
 * Build the child's theme list: eligible themes only, alphabetical, with the
 * currently active theme always kept (the child must be able to see where they
 * are, even if today's plan drifted below the threshold).
 */
export function kidThemeOptions(input: {
  todayConceptKeys: readonly string[];
  candidates: readonly ThemeCoverageCandidate[];
  activeSetId: string | null;
}): ThemeCoverageOption[] {
  const scored = input.candidates.map((candidate) => {
    const coverage = themeCoverage(input.todayConceptKeys, candidate.coveredKeys);
    return {
      setId: candidate.setId,
      name: candidate.name,
      coverage,
      eligible: coverage >= MIN_KID_THEME_COVERAGE,
    } satisfies ThemeCoverageOption;
  });
  const picked = scored.filter(
    (option) => option.eligible || option.setId === input.activeSetId,
  );
  // Never let today's plan silently remove the whole feature: when fewer than
  // two themes clear the bar, top up with the best-covered themes that paint
  // at least something (missing pictures fall back to the glyph).
  if (picked.length < 2) {
    const rest = scored
      .filter((option) => !picked.includes(option) && option.coverage > 0)
      .sort((a, b) => b.coverage - a.coverage);
    while (picked.length < 2 && rest.length) picked.push(rest.shift()!);
  }
  return picked.sort((a, b) => a.name.localeCompare(b.name));
}

/** The button only appears when there is a real choice to make. */
export function kidThemeSwitcherVisible(input: {
  enabled: boolean;
  options: readonly ThemeCoverageOption[];
}): boolean {
  return input.enabled && input.options.length >= 2;
}

/**
 * Which artwork should a theme tile show?
 *
 * The child understands "other pictures" best when every tile shows the SAME
 * activity that is currently big on the card. So prefer the active concept's
 * artwork; fall back to any artwork from today's plan; otherwise nothing (the
 * tile then shows the palette glyph).
 */
export function pickThemeSampleKey(input: {
  activeConceptKey: string | null | undefined;
  todayConceptKeys: readonly string[];
  availableKeys: readonly string[];
}): string | null {
  const have = new Set(input.availableKeys.filter((key) => key));
  if (input.activeConceptKey && have.has(input.activeConceptKey)) {
    return input.activeConceptKey;
  }
  for (const key of input.todayConceptKeys) {
    if (key && have.has(key)) return key;
  }
  return null;
}
