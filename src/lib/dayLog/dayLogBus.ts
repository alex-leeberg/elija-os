/**
 * dayLogBus — "the day just recorded something, show it now".
 *
 * A tap in the talker, a tick-off in the parent view and a later addition all
 * have to move the same pills within the same second, without a page reload and
 * without every surface owning its own fetch.
 */
const EVENT = "elija:day-log-reload";

export function requestDayLogReload(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function subscribeDayLogReload(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
