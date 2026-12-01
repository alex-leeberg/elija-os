/** Short-lived browser memory, scoped by caller identity and date. */
export function createDayStatusCache<T>(ttlMs = 30_000, now = () => Date.now()) {
  const values = new Map<string, { value: T; expires: number }>();
  const pending = new Map<string, Promise<T>>();
  let generation = 0;
  return {
    peek(key: string): T | undefined {
      const entry = values.get(key);
      return entry && entry.expires > now() ? entry.value : undefined;
    },
    set(key: string, value: T) {
      values.set(key, { value, expires: now() + ttlMs });
    },
    clear() {
      generation += 1;
      values.clear();
      pending.clear();
    },
    load(key: string, fetcher: () => Promise<T>): Promise<T> {
      const cached = this.peek(key);
      if (cached !== undefined) return Promise.resolve(cached);
      const running = pending.get(key);
      if (running) return running;
      const started = generation;
      const request = fetcher().then((value) => {
        if (generation === started) this.set(key, value);
        return value;
      }).finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
      pending.set(key, request);
      return request;
    },
  };
}