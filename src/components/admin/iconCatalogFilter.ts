/** Pure filter for the central icon catalog: categories OR-combined, search AND. */
export function filterIconCatalog<T extends { name: string; category: string; keywords: string }>(
  catalog: ReadonlyArray<T>,
  query: string,
  categories: ReadonlyArray<string>,
): T[] {
  const q = query.trim().toLowerCase();
  return catalog.filter(
    (e) =>
      (categories.length === 0 || categories.includes(e.category)) &&
      (!q || e.name.includes(q) || e.keywords.toLowerCase().includes(q)),
  );
}
