/**
 * Small read-only device copies (localStorage) for the Kid View offline
 * guarantee: the "Ich möchte" catalogue and the family's promises
 * (hourglass, calendar, pause). Mirrors only — never written back, no outbox.
 */
const PREFIX = "elija.offline.copy.v1.";

export function storeDeviceCopy(name: string, scope: string, value: unknown): void {
  try { localStorage.setItem(`${PREFIX}${name}`, JSON.stringify({ scope, value })); } catch { /* full */ }
}

export function readDeviceCopy<T>(name: string, scope: string): T | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${name}`);
    if (!raw) return null;
    const s = JSON.parse(raw) as { scope?: string; value?: T };
    return s.scope === scope && s.value != null ? s.value : null;
  } catch { return null; }
}
