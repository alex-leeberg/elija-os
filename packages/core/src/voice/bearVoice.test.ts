import { describe, expect, it } from "vitest";
import { bearVoiceFor } from "./bearVoice";

describe("bearVoiceFor", () => {
  it("English bear speaks with Brian", () => expect(bearVoiceFor("en")).toBe("nPczCjzI2devNBz1zQrb"));
  it("German bear stays George", () => expect(bearVoiceFor("de")).toBe("JBFqnCBsd6RMkjVDRZzb"));
  it("unknown language falls back to George", () => expect(bearVoiceFor(undefined)).toBe("JBFqnCBsd6RMkjVDRZzb"));
});
