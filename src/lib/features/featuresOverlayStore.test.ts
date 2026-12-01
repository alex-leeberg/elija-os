import { beforeEach, describe, expect, it } from "vitest";

import {
  closeFeaturesOverlay,
  openFeaturesOverlay,
  useFeaturesOverlay,
} from "@/lib/features/featuresOverlayStore";

describe("featuresOverlayStore", () => {
  beforeEach(() => {
    useFeaturesOverlay.setState({ open: false, mode: "overlay" });
  });

  it("defaults to the full-screen overlay (founder letter, footers)", () => {
    openFeaturesOverlay();
    expect(useFeaturesOverlay.getState()).toMatchObject({ open: true, mode: "overlay" });
  });

  it("pricing asks for its own tall drawer", () => {
    openFeaturesOverlay("pricingDrawer");
    expect(useFeaturesOverlay.getState()).toMatchObject({ open: true, mode: "pricingDrawer" });
  });

  it("closing leaves the last mode intact so only one host can be open", () => {
    openFeaturesOverlay("pricingDrawer");
    closeFeaturesOverlay();
    const state = useFeaturesOverlay.getState();
    expect(state.open).toBe(false);
    expect(state.mode).toBe("pricingDrawer");
  });

  it("re-opening from another door switches the presentation", () => {
    openFeaturesOverlay("pricingDrawer");
    closeFeaturesOverlay();
    openFeaturesOverlay();
    expect(useFeaturesOverlay.getState()).toMatchObject({ open: true, mode: "overlay" });
  });
});
