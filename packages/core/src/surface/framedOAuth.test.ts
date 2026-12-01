import { describe, expect, it } from "vitest";

import { isFramedContext, shouldBlockFramedOAuth } from "./framedOAuth";

describe("isFramedContext", () => {
  it("is false for a top-level window", () => {
    const win = {} as Record<string, unknown>;
    win['self'] = win;
    win['top'] = win;
    expect(isFramedContext(win)).toBe(false);
  });

  it("is true when self !== top", () => {
    const win = { self: {}, top: {} };
    expect(isFramedContext(win)).toBe(true);
  });

  it("treats a throwing cross-origin top as framed", () => {
    const win = {
      get self() {
        return win;
      },
      get top(): unknown {
        throw new Error("cross-origin");
      },
    };
    expect(isFramedContext(win)).toBe(true);
  });

  it("is false for a missing window (SSR)", () => {
    expect(isFramedContext(undefined)).toBe(false);
    expect(isFramedContext(null)).toBe(false);
  });
});

describe("shouldBlockFramedOAuth", () => {
  it("blocks framed preview / localhost hosts", () => {
    expect(shouldBlockFramedOAuth({ framed: true, host: "localhost" })).toBe(true);
    expect(
      shouldBlockFramedOAuth({ framed: true, host: "id-preview--x.lovableproject.com" }),
    ).toBe(true);
    expect(shouldBlockFramedOAuth({ framed: true, host: "elija.lovable.app" })).toBe(true);
  });

  it("never blocks a real production host, even framed", () => {
    expect(shouldBlockFramedOAuth({ framed: true, host: "app.elija.life" })).toBe(false);
    expect(shouldBlockFramedOAuth({ framed: true, host: "www.elija.life" })).toBe(false);
  });

  it("never blocks an unframed context", () => {
    expect(shouldBlockFramedOAuth({ framed: false, host: "localhost" })).toBe(false);
  });
});
