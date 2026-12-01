/**
 * Offline-first warm-up order for the Kid View voice cache. Everything is
 * always downloaded; only the ORDER changes, so the lines a family really uses
 * are offline first (Elija: the food talker) and the rest follows in full.
 *
 * Tier 0: carrier phrases (unlock modular playback for every activity).
 * Tier 1: today's plan lines (contain a label planned today).
 * Tier 2: sentences this family's child actually said, most used first.
 * Tier 3: everything else, in stable manifest order.
 */
export type RankableClip = { text: string };

export function rankManifestClips<T extends RankableClip>(
  clips: readonly T[],
  signals: {
    carrierTexts?: readonly string[];
    todayLabels?: readonly string[];
    usage?: ReadonlyMap<string, number>;
  },
): T[] {
  const norm = (s: string) =>
    s.replace(/[„“”‚‘’"'«»‹›]/g, "").trim().toLowerCase();
  const carriers = new Set((signals.carrierTexts ?? []).map(norm).filter((c) => c.length > 0));
  const labels = (signals.todayLabels ?? []).map(norm).filter((l) => l.length >= 2);
  const usage = new Map<string, number>();
  for (const [k, v] of signals.usage ?? []) usage.set(norm(k), (usage.get(norm(k)) ?? 0) + v);
  const scored = clips.map((clip, index) => {
    const text = norm(clip.text);
    const used = usage.get(text) ?? 0;
    const tier = carriers.has(text)
      ? 0
      : labels.some((l) => text.includes(l))
        ? 1
        : used > 0
          ? 2
          : 3;
    return { clip, index, tier, used };
  });
  scored.sort((a, b) => a.tier - b.tier || b.used - a.used || a.index - b.index);
  return scored.map((s) => s.clip);
}
