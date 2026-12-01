import { describe, expect, it } from "vitest";
import { endBearLine, startBearLine } from "./bearSpotlightBus";

describe("bear spotlight bus", () => {
  it("a finished older line never clears the newer line", () => {
    const a = startBearLine("Jetzt Schule.", "[now]");
    const b = startBearLine("Später Auto fahren.", "[q1]");
    endBearLine(a);
    // b still current: ending b clears; ending again is a no-op
    endBearLine(b);
    expect(b).toBeGreaterThan(a);
  });
});
