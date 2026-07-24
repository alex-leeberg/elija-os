import { afterEach, beforeEach, describe, expect, it } from "vitest";

// Minimal in-memory localStorage + window shim so we can exercise the
// elijaSession helpers without booting jsdom (per project testing policy:
// pure logic only, no UI/DOM env).
function installLocalStorageShim() {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { window: unknown }).window = { localStorage };
}

function uninstallLocalStorageShim() {
  delete (globalThis as Record<string, unknown>).window;
}

describe("attachElijaCloudDeviceSession", () => {
  beforeEach(() => {
    installLocalStorageShim();
  });
  afterEach(() => {
    uninstallLocalStorageShim();
  });

  it("merges cloud fields into an existing candidate session", async () => {
    const { startElijaDeviceSession, attachElijaCloudDeviceSession, getElijaDeviceSession } =
      await import("./elijaSession");

    expect(startElijaDeviceSession("1234")).toBe(true);
    attachElijaCloudDeviceSession({
      deviceToken: "tok-abc",
      familyId: "fam-1",
      deviceId: "dev-1",
      expiresAt: "2026-12-31T00:00:00.000Z",
    });
    const stored = getElijaDeviceSession();
    expect(stored?.authenticated).toBe(true);
    expect(stored?.deviceToken).toBe("tok-abc");
    expect(stored?.familyId).toBe("fam-1");
    expect(stored?.deviceId).toBe("dev-1");
    expect(stored?.expiresAt).toBe("2026-12-31T00:00:00.000Z");
    expect(typeof stored?.startedAt).toBe("string");
  });

  it("self-heals when the candidate record was evicted (Safari ITP)", async () => {
    const { clearElijaDeviceSession, attachElijaCloudDeviceSession, getElijaDeviceSession } =
      await import("./elijaSession");

    clearElijaDeviceSession();
    expect(getElijaDeviceSession()).toBeNull();

    attachElijaCloudDeviceSession({
      deviceToken: "tok-xyz",
      familyId: "fam-2",
      deviceId: "dev-2",
      expiresAt: "2027-01-01T00:00:00.000Z",
    });

    const stored = getElijaDeviceSession();
    expect(stored).not.toBeNull();
    expect(stored?.authenticated).toBe(true);
    expect(stored?.deviceToken).toBe("tok-xyz");
    expect(stored?.familyId).toBe("fam-2");
    expect(stored?.deviceId).toBe("dev-2");
    expect(stored?.expiresAt).toBe("2027-01-01T00:00:00.000Z");
    expect(typeof stored?.startedAt).toBe("string");
  });

  it("never demotes authenticated to false on repeated merges", async () => {
    const { startElijaDeviceSession, attachElijaCloudDeviceSession, getElijaDeviceSession } =
      await import("./elijaSession");

    expect(startElijaDeviceSession("9999")).toBe(true);
    attachElijaCloudDeviceSession({ deviceToken: "tok-1" });
    attachElijaCloudDeviceSession({ deviceToken: "tok-2", familyId: "fam-3" });
    const stored = getElijaDeviceSession();
    expect(stored?.authenticated).toBe(true);
    expect(stored?.deviceToken).toBe("tok-2");
    expect(stored?.familyId).toBe("fam-3");
  });
});
