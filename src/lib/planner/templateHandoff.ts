import type { RoutineTemplate } from "@/types/elija";

/**
 * One-shot cross-route handoff for "Apply template" → /admin/queue.
 *
 * Module-scope ref is the source of truth (synchronous, no JSON dance).
 * `sessionStorage` is a defensive mirror so a hard refresh during the
 * Templates → Queue transition doesn't lose the payload.
 */
const STORAGE_KEY = "elija:pending-template";

let pending: RoutineTemplate | null = null;

/**
 * Deep clone a template. Uses `structuredClone` when available (all modern
 * browsers we target) and falls back to a JSON round-trip for older Safari /
 * weird SSR contexts. CRITICAL: every cross-boundary handoff (handoff store,
 * IDB read, draft creation) must clone, otherwise editing a draft mutates the
 * Templates page's source-of-truth array in-place.
 */
export function deepCloneTemplate(template: RoutineTemplate): RoutineTemplate {
  if (typeof structuredClone === "function") {
    return structuredClone(template);
  }
  return JSON.parse(JSON.stringify(template)) as RoutineTemplate;
}

export function setPendingTemplate(template: RoutineTemplate): void {
  pending = deepCloneTemplate(template);
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
  } catch {
    /* non-fatal */
  }
}

export function consumePendingTemplate(): RoutineTemplate | null {
  let value = pending;
  if (!value) {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) value = JSON.parse(raw) as RoutineTemplate;
    } catch {
      value = null;
    }
  }
  pending = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* non-fatal */
  }
  return value ? deepCloneTemplate(value) : null;
}
