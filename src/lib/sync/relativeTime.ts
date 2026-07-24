/**
 * Pure i18n-aware relative-time formatter for sync freshness badges.
 * Returns a translation key + interpolation count so the caller can
 * resolve it through react-i18next using the active locale.
 */

export type RelativeTimeKey =
  | "history:sync.never"
  | "history:sync.justNow"
  | "history:sync.secondsAgo"
  | "history:sync.minutesAgo"
  | "history:sync.hoursAgo"
  | "history:sync.daysAgo";

export type RelativeTimeResult = {
  key: RelativeTimeKey;
  count: number;
};

export function formatRelativeTime(
  lastSyncAt: number | null,
  now: number = Date.now(),
): RelativeTimeResult {
  if (!lastSyncAt) return { key: "history:sync.never", count: 0 };
  const diff = Math.max(0, now - lastSyncAt);
  const sec = Math.floor(diff / 1000);
  if (sec < 5) return { key: "history:sync.justNow", count: 0 };
  if (sec < 60) return { key: "history:sync.secondsAgo", count: sec };
  const min = Math.floor(sec / 60);
  if (min < 60) return { key: "history:sync.minutesAgo", count: min };
  const hr = Math.floor(min / 60);
  if (hr < 24) return { key: "history:sync.hoursAgo", count: hr };
  const day = Math.floor(hr / 24);
  return { key: "history:sync.daysAgo", count: day };
}
