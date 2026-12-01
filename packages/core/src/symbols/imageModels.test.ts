import { describe, expect, it } from "vitest";
import { IMAGE_MODELS, resolveImageModel } from "./imageModels";

describe("image model catalog", () => {
  it("defaults to GPT Image 2.5 Sunburst at 1 fish", () => {
    const m = resolveImageModel(null);
    expect(m.gatewayModel).toBe("openai/gpt-image-2.5-sunburst");
    expect(m.priceFish).toBe(1);
  });
  it("unknown keys fall back to the cheapest default", () => {
    expect(resolveImageModel("nope").priceFish).toBe(1);
  });
  it("prices Gemini Flash Lite at 3 and Gemini Pro at 12 fish", () => {
    expect(resolveImageModel("gemini-3.1-flash-lite-image").priceFish).toBe(3);
    expect(resolveImageModel("gemini-3-pro-image").priceFish).toBe(12);
  });
  it("has unique keys", () => {
    expect(new Set(IMAGE_MODELS.map((m) => m.key)).size).toBe(IMAGE_MODELS.length);
  });
});
