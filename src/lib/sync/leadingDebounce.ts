/**
 * Phase 1 — leading-edge debounce for realtime subscriptions.
 *
 * First invocation in an idle window fires IMMEDIATELY (chat-app feel).
 * Subsequent invocations within `waitMs` are coalesced into a single
 * trailing call after the window closes. After the trailing call, the
 * cycle resets.
 *
 * Pure factory, no React, no timers leaked between debouncers.
 */
export type LeadingDebounced = {
  call: () => void;
  cancel: () => void;
};

export type LeadingDebounceTimers = {
  set: (cb: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

const defaultTimers: LeadingDebounceTimers = {
  set: (cb, ms) => (typeof window !== "undefined" ? window.setTimeout(cb, ms) : setTimeout(cb, ms)),
  clear: (handle) => {
    if (typeof window !== "undefined") window.clearTimeout(handle as number);
    else clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export function leadingDebounce(
  fn: () => void,
  waitMs: number,
  timers: LeadingDebounceTimers = defaultTimers,
): LeadingDebounced {
  let handle: unknown = null;
  let pendingTrailing = false;

  function reset() {
    handle = null;
    if (pendingTrailing) {
      pendingTrailing = false;
      // Trailing fire — also opens the next leading window via the same
      // reset path so a burst that lands EXACTLY on the boundary still
      // gets exactly one fire.
      handle = timers.set(reset, waitMs);
      fn();
    }
  }

  return {
    call: () => {
      if (handle == null) {
        // Leading edge — fire immediately, then open the cooldown window.
        handle = timers.set(reset, waitMs);
        fn();
      } else {
        pendingTrailing = true;
      }
    },
    cancel: () => {
      if (handle != null) {
        timers.clear(handle);
        handle = null;
      }
      pendingTrailing = false;
    },
  };
}
