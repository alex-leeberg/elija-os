/**
 * The Data API returns at most 1000 rows per request and truncates silently.
 * Wrap any query that can grow past that (pictures, concepts) so every page is
 * read. `build(from, to)` must return a fresh query with a stable order.
 */
export const FETCH_PAGE_SIZE = 1000;

export async function fetchAllRows<T = any>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  pageSize = FETCH_PAGE_SIZE,
): Promise<{ data: T[]; error: any }> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    // A half list would silently swap pictures for fallbacks — fail loudly.
    if (error) throw new Error(`fetch-all-rows-failed: ${error.message ?? error}`);
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) return { data: all, error: null };
  }
}

/**
 * Look up rows by a large id list without hitting URL length or the 1000-row
 * cap: ids are de-duplicated, chunked, and each chunk is paged.
 */
export const ID_CHUNK_SIZE = 150;

export async function fetchByIds<T = any>(
  ids: Iterable<string | null | undefined>,
  build: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>,
  chunkSize = ID_CHUNK_SIZE,
): Promise<{ data: T[]; error: any }> {
  const unique = Array.from(new Set(Array.from(ids).filter((x): x is string => !!x)));
  const all: T[] = [];
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const { data } = await fetchAllRows<T>((from, to) => build(chunk, from, to));
    all.push(...data);
  }
  return { data: all, error: null };
}
