import { describe, expect, it } from "vitest";

import { shouldOpenOverlay, type LinkActivation } from "./hybridOverlayLink";

const plain: LinkActivation = {
  button: 0,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  defaultPrevented: false,
};

describe("shouldOpenOverlay", () => {
  it("uses the overlay only for an unmodified primary click", () => {
    expect(shouldOpenOverlay(plain)).toBe(true);
  });

  it.each(["altKey", "ctrlKey", "metaKey", "shiftKey"] as const)(
    "preserves browser navigation when %s is pressed",
    (key) => expect(shouldOpenOverlay({ ...plain, [key]: true })).toBe(false),
  );

  it("preserves middle-click and already handled events", () => {
    expect(shouldOpenOverlay({ ...plain, button: 1 })).toBe(false);
    expect(shouldOpenOverlay({ ...plain, defaultPrevented: true })).toBe(false);
  });
});