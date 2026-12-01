import { beforeEach, describe, expect, it } from "vitest";

import { closeTideOverlay, openTideOverlay, useTideOverlay } from "./tideOverlayStore";

describe("tideOverlayStore", () => {
  beforeEach(() => closeTideOverlay());

  it("opens and closes without changing route state", () => {
    expect(useTideOverlay.getState().open).toBe(false);
    openTideOverlay();
    expect(useTideOverlay.getState().open).toBe(true);
    expect(useTideOverlay.getState().section).toBeNull();
    closeTideOverlay();
    expect(useTideOverlay.getState().open).toBe(false);
  });

  it("remembers the chapter to open at and forgets it on close", () => {
    openTideOverlay("sequence");
    expect(useTideOverlay.getState().section).toBe("sequence");
    closeTideOverlay();
    expect(useTideOverlay.getState().section).toBeNull();
  });

  it("opens at the top when used as a click handler", () => {
    openTideOverlay({ type: "click" });
    expect(useTideOverlay.getState()).toMatchObject({ open: true, section: null });
  });
});
