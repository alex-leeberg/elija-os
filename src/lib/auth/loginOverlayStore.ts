/**
 * loginOverlayStore — a module-level store so ANY surface can ask for the
 * sign-in overlay without a provider being threaded through it.
 *
 * The sign-in door used to be the `/login` page, which is a dead end inside the
 * demo: a visitor reading the founder's letter lost the screen they came from.
 * The overlay opens on top of whatever is showing and closes back onto it. The
 * `/login` route stays exactly as it is for bookmarks, and the Stripe signup
 * flow is untouched.
 */
import { useSyncExternalStore } from "react";

import {
  LOGIN_RETURN_FALLBACK,
  sanitizeLoginReturnPath,
} from "@elija-os/core/auth/loginReturnPath";

type LoginOverlayState = {
  /** True while the sign-in overlay owns the screen. */
  open: boolean;
  /**
   * Same-origin path the OAuth broker should return to — by default the screen
   * the visitor opened the overlay from, so a Google round trip does not lose
   * their context. Always sanitised; falls back to `/login`.
   */
  returnPath: string;
};

const CLOSED: LoginOverlayState = { open: false, returnPath: LOGIN_RETURN_FALLBACK };

let state: LoginOverlayState = CLOSED;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Exported for unit tests — no React needed. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): LoginOverlayState {
  return state;
}

function currentPath(): string {
  if (typeof window === "undefined") return LOGIN_RETURN_FALLBACK;
  return sanitizeLoginReturnPath(`${window.location.pathname}${window.location.search}`);
}

export function openLoginOverlay(returnPath?: string): void {
  if (state.open) return;
  state = {
    open: true,
    returnPath: returnPath ? sanitizeLoginReturnPath(returnPath) : currentPath(),
  };
  emit();
}

export function closeLoginOverlay(): void {
  if (!state.open) return;
  state = CLOSED;
  emit();
}

/** Test helper: drop back to the closed state without notifying nobody twice. */
export function resetLoginOverlay(): void {
  state = CLOSED;
  emit();
}


export function useLoginOverlay(): LoginOverlayState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
