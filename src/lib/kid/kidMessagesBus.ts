/**
 * kidMessagesBus — "reload the child's sentences now".
 *
 * The inbox horizon is the start of the DISPLAYED Elija day. When a parent pulls
 * tomorrow forward (or steps back to today), that horizon moves immediately, so
 * the day-rollover box has to be able to wake every inbox reader without a
 * page reload and without waiting for the 30s poll.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export function requestKidMessagesReload(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (err) {
      console.error("[kidMessagesBus] listener failed", err);
    }
  }
}

export function subscribeKidMessagesReload(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
