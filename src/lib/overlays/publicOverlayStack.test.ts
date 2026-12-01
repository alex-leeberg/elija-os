import { beforeEach, describe, expect, it } from "vitest";

import {
  nextOpenKeys,
  usePublicOverlayStack,
  type PublicOverlayKey,
} from "@/lib/overlays/publicOverlayStack";

describe("nextOpenKeys", () => {
  it("registers a surface once, however often it reports open", () => {
    let keys: PublicOverlayKey[] = [];
    keys = nextOpenKeys(keys, "legal", true);
    keys = nextOpenKeys(keys, "legal", true);
    expect(keys).toEqual(["legal"]);
  });

  it("keeps the letter protected while a second surface is still open", () => {
    let keys = nextOpenKeys(nextOpenKeys([], "features", true), "login", true);
    keys = nextOpenKeys(keys, "features", false);
    expect(keys).toEqual(["login"]);
    keys = nextOpenKeys(keys, "login", false);
    expect(keys).toEqual([]);
  });

  it("keeps the underlying founder drawer protected while the gallery is open", () => {
    expect(nextOpenKeys([], "gallery", true)).toEqual(["gallery"]);
    expect(nextOpenKeys(["gallery"], "gallery", false)).toEqual([]);
  });

  it("closing an unknown surface is a no-op", () => {
    expect(nextOpenKeys(["legal"], "features", false)).toEqual(["legal"]);
  });
});

describe("publicOverlayStack store", () => {
  beforeEach(() => {
    usePublicOverlayStack.setState({ openKeys: [] });
  });

  it("reports open while any surface is registered", () => {
    const { setOverlayOpen } = usePublicOverlayStack.getState();
    expect(usePublicOverlayStack.getState().openKeys.length).toBe(0);
    setOverlayOpen("features", true);
    setOverlayOpen("legal", true);
    expect(usePublicOverlayStack.getState().openKeys.length).toBe(2);
    setOverlayOpen("features", false);
    expect(usePublicOverlayStack.getState().openKeys).toEqual(["legal"]);
    setOverlayOpen("legal", false);
    expect(usePublicOverlayStack.getState().openKeys).toEqual([]);
  });

  it("keeps the same array when nothing changed", () => {
    const { setOverlayOpen } = usePublicOverlayStack.getState();
    setOverlayOpen("legal", true);
    const first = usePublicOverlayStack.getState().openKeys;
    setOverlayOpen("legal", true);
    expect(usePublicOverlayStack.getState().openKeys).toBe(first);
  });
});
