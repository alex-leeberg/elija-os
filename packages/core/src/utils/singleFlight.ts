export type SingleFlightSlot<T> = { current: Promise<T> | null };

/** Coalesce simultaneous calls into one promise, then release the slot. */
export function runSingleFlight<T>(slot: SingleFlightSlot<T>, task: () => Promise<T>): Promise<T> {
  if (slot.current) return slot.current;
  const pending = task().finally(() => {
    if (slot.current === pending) slot.current = null;
  });
  slot.current = pending;
  return pending;
}