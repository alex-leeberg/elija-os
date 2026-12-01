/**
 * Feature tiers and the changelog.
 *
 * - `major`    → a reason a family chooses Elija OS: landing rail, /features, hub tiles.
 * - `update`   → a smaller improvement: only listed in "Was ist neu" under its release.
 * - `internal` → founder/CMS/marketing tooling: never shown publicly.
 */
export const FEATURE_TIERS = ["major", "update", "internal"] as const;
export type FeatureTier = (typeof FEATURE_TIERS)[number];

export function coerceFeatureTier(value: unknown): FeatureTier {
  return value === "update" || value === "internal" ? value : "major";
}

/** Only main features belong in public feature lists. */
export function onlyMainFeatures<T extends { tier?: FeatureTier | null }>(rows: readonly T[]): T[] {
  return rows.filter((row) => coerceFeatureTier(row.tier) === "major");
}

/** Numeric, segment-wise version compare: 1.10 > 1.9, 1.2.1 > 1.2. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const pb = b.split(".").map((part) => Number.parseInt(part, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isReleaseVersion(value: string): boolean {
  return /^\d+\.\d+(?:\.\d+)?$/.test(value);
}

export type ReleaseLike = { version: string };

/** Newest first. */
export function sortReleasesDesc<T extends ReleaseLike>(releases: readonly T[]): T[] {
  return [...releases].sort((a, b) => compareVersions(b.version, a.version));
}

export function latestReleaseVersion(releases: readonly ReleaseLike[]): string | null {
  return sortReleasesDesc(releases)[0]?.version ?? null;
}

/**
 * Attach each `update` card to its release. Releases without cards stay (a
 * release may carry only a summary); cards without a known release are dropped.
 */
export function groupChangelog<
  R extends ReleaseLike,
  F extends { tier?: FeatureTier | null; releaseVersion?: string | null },
>(releases: readonly R[], features: readonly F[]): Array<R & { features: F[] }> {
  return sortReleasesDesc(releases).map((release) => ({
    ...release,
    features: features.filter(
      (feature) => coerceFeatureTier(feature.tier) === "update" && feature.releaseVersion === release.version,
    ),
  }));
}
