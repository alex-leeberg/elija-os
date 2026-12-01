import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARENT_BUTTON_ICON,
  PARENT_BUTTON_MAX_LENGTH,
  defaultParentButtonText,
  normalizeParentButtonIcon,
  normalizeParentButtonText,
  resolveParentButton,
} from "./parentButton";

describe("resolveParentButton", () => {
  it("falls back to the built-in sentence per locale", () => {
    expect(resolveParentButton(null, "de").spokenText).toBe(defaultParentButtonText("de"));
    expect(resolveParentButton(null, "en").spokenText).toBe(defaultParentButtonText("en"));
    expect(resolveParentButton(null, "de").isDefaultText).toBe(true);
  });

  it("uses the family's own sentence", () => {
    const out = resolveParentButton({ enabled: true, text: "  Ich will  Oma  ", icon: "heart" }, "de");
    expect(out.spokenText).toBe("Ich will Oma");
    expect(out.icon).toBe("heart");
    expect(out.isDefaultText).toBe(false);
  });

  it("treats an empty sentence as the default", () => {
    const out = resolveParentButton({ enabled: true, text: "   ", icon: null }, "de");
    expect(out.spokenText).toBe(defaultParentButtonText("de"));
    expect(out.icon).toBe(DEFAULT_PARENT_BUTTON_ICON);
  });

  it("caps an overlong sentence", () => {
    const out = resolveParentButton({ enabled: true, text: "a".repeat(400), icon: null }, "de");
    expect(out.spokenText).toHaveLength(PARENT_BUTTON_MAX_LENGTH);
  });

  it("rejects a nonsense icon name", () => {
    expect(resolveParentButton({ enabled: true, text: null, icon: "Users;drop" }, "de").icon).toBe(
      DEFAULT_PARENT_BUTTON_ICON,
    );
  });

  it("keeps the off state", () => {
    expect(resolveParentButton({ enabled: false, text: "x", icon: "heart" }, "de").enabled).toBe(false);
  });
});

describe("normalizers", () => {
  it("stores null instead of an empty sentence", () => {
    expect(normalizeParentButtonText("  ")).toBeNull();
    expect(normalizeParentButtonText("Ich will Oma")).toBe("Ich will Oma");
  });

  it("stores null instead of an empty icon and sanitises the rest", () => {
    expect(normalizeParentButtonIcon(null)).toBeNull();
    expect(normalizeParentButtonIcon("Heart")).toBe("heart");
    expect(normalizeParentButtonIcon("../evil")).toBe(DEFAULT_PARENT_BUTTON_ICON);
  });
});
