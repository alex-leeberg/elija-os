import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  readToolboxCollapsed,
  toolboxCollapseKey,
  writeToolboxCollapsed,
} from "./toolboxCollapse";

const store = new Map<string, string>();
const fakeWindow = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
};

describe("toolboxCollapse", () => {
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = fakeWindow;
  });

  afterAll(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it("starts Live quietly and keeps Plan expanded", () => {
    expect(readToolboxCollapsed("live")).toBe(true);
    expect(readToolboxCollapsed("plan")).toBe(false);
  });

  it("round-trips the collapsed state", () => {
    writeToolboxCollapsed("live", true);
    expect(readToolboxCollapsed("live")).toBe(true);
    writeToolboxCollapsed("live", false);
    expect(readToolboxCollapsed("live")).toBe(false);
    expect(store.get(toolboxCollapseKey("live"))).toBe("0");
  });

  it("keeps Live and Plan independent", () => {
    writeToolboxCollapsed("plan", true);
    expect(readToolboxCollapsed("plan")).toBe(true);
    expect(readToolboxCollapsed("live")).toBe(true);
  });

  it("uses the per-surface defaults without a browser", () => {
    delete (globalThis as { window?: unknown }).window;
    expect(readToolboxCollapsed("live")).toBe(true);
    expect(readToolboxCollapsed("plan")).toBe(false);
    expect(() => writeToolboxCollapsed("live", true)).not.toThrow();
  });

  it("uses stable storage keys", () => {
    expect(toolboxCollapseKey("live")).toBe("elija.toolbox.collapsed.live");
    expect(toolboxCollapseKey("plan")).toBe("elija.toolbox.collapsed.plan");
  });
});
