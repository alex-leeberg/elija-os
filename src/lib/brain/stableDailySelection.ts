function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Stable for a whole Berlin day, with no SSR/client randomisation drift. */
export function stableDailySelection<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  dayKey: string,
  limit = 10,
): T[] {
  return [...items]
    .sort((a, b) => {
      const score = hashText(`${dayKey}:${keyOf(a)}`) - hashText(`${dayKey}:${keyOf(b)}`);
      return score || keyOf(a).localeCompare(keyOf(b));
    })
    .slice(0, Math.max(0, limit));
}