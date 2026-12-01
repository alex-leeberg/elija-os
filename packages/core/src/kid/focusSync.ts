/** Commands and observations are separate: a child tap never becomes a command. */
export const FOCUS_REPORT_STABLE_MS = 5_000;
export type FocusState = {
  commandSequence: number;
  commandOpen: boolean;
  commandAt: string | null;
  observedOpen: boolean;
  observedSequence: number;
  observedAt: string | null;
};
export const EMPTY_FOCUS_STATE: FocusState = {
  commandSequence: 0, commandOpen: false, commandAt: null,
  observedOpen: false, observedSequence: 0, observedAt: null,
};
export function parentFocusOpen(state: FocusState): boolean {
  return state.observedSequence === state.commandSequence && state.observedAt !== null
    ? state.observedOpen : state.commandOpen;
}
export function focusReportReady(changedAt: number, now: number): boolean {
  return now - changedAt >= FOCUS_REPORT_STABLE_MS;
}
export function shouldApplyFocusCommand(consumed: number, incoming: number): boolean {
  return incoming > consumed;
}

/** Network snapshots may arrive after a newer command or observation. */
export function reconcileFocusState(previous: FocusState | null, next: FocusState): FocusState {
  if (previous && (next.commandSequence < previous.commandSequence ||
    (next.commandSequence === previous.commandSequence &&
      (next.observedAt ?? "") < (previous.observedAt ?? "")))) return previous;
  return next;
}

/** One request at a time; retain only the latest waiting observation.
 * Serial admission means an old report can never finish AFTER its successor.
 * isCurrent is checked after waiting too, so a family switch drops old work.
 */
export function createFocusReporter<T>(send: (value: T) => Promise<void>, isCurrent: (value: T) => boolean) {
  let pending: T | undefined;
  let running: Promise<void> | null = null;
  async function drain() {
    while (pending !== undefined) {
      const value = pending;
      pending = undefined;
      if (isCurrent(value)) {
        try { await send(value); } catch { /* Reporting never blocks picture taps. */ }
      }
    }
  }
  const report = (value: T): Promise<void> => {
    pending = value;
    if (!running) running = drain().finally(() => {
      running = null;
      // A caller can enqueue between drain's last iteration and this microtask.
      if (pending !== undefined) void report(pending);
    });
    return running;
  };
  return report;
}