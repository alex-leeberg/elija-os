import { ELIJA_BOOTSTRAP_DEVICE_PIN, ELIJA_DEVICE_PIN_LENGTH } from "@/lib/auth/devicePin";

const SESSION_KEY = "elijaos-device-session";

export type ElijaDeviceSession = {
  authenticated: true;
  startedAt: string;
  deviceToken?: string;
  familyId?: string;
  deviceId?: string;
  expiresAt?: string;
};

export function getPinLength() {
  return ELIJA_DEVICE_PIN_LENGTH;
}

export function hasElijaDeviceSession() {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<ElijaDeviceSession>;
    return parsed.authenticated === true;
  } catch {
    return false;
  }
}

/**
 * Start a local-only "candidate" session. We accept any 4-digit PIN locally
 * because the source of truth is the cloud device record (the family's PIN
 * may be anything, not just the bootstrap `0000`). The actual cloud session
 * attach happens via `attachElijaCloudDeviceSession` once the server has
 * verified the PIN. If the cloud rejects the PIN AND the PIN doesn't match
 * the offline bootstrap, the caller is responsible for tearing the session
 * down via `clearElijaDeviceSession`.
 */
export function startElijaDeviceSession(pin: string) {
  if (typeof window === "undefined") return false;
  if (!/^\d+$/.test(pin) || pin.length !== ELIJA_DEVICE_PIN_LENGTH) return false;

  const session: ElijaDeviceSession = {
    authenticated: true,
    startedAt: new Date().toISOString(),
  };

  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return true;
}

/** True if the PIN matches the offline-only bootstrap PIN (no cloud needed). */
export function isElijaBootstrapPin(pin: string) {
  return pin === ELIJA_BOOTSTRAP_DEVICE_PIN;
}

export function getElijaDeviceSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ElijaDeviceSession>;
    if (parsed.authenticated !== true) return null;
    return parsed as ElijaDeviceSession;
  } catch {
    return null;
  }
}

/**
 * Merge a cloud-issued device session into local storage.
 *
 * Hotfix (iPad PIN redirect loop): previously this function early-returned
 * when the local candidate record was missing. On iPad Safari with ITP /
 * PWA storage partitioning, the candidate record written by
 * `startElijaDeviceSession` could be evicted between PIN entry and the
 * cloud handshake completing — silently dropping the deviceToken and
 * bouncing the user back to the PIN pad. We now self-heal by writing a
 * brand-new full session record from the cloud payload when the candidate
 * is absent.
 */
export function attachElijaCloudDeviceSession(session: Omit<ElijaDeviceSession, "authenticated" | "startedAt">) {
  if (typeof window === "undefined") return;
  const current = getElijaDeviceSession();
  const base: ElijaDeviceSession = current ?? {
    authenticated: true,
    startedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      ...base,
      ...session,
      authenticated: true,
    }),
  );
}

export function clearElijaDeviceSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}
