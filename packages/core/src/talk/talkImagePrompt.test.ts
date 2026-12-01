import { describe, expect, it } from "vitest";
import { buildTalkImagePrompt } from "./talkImagePrompt";

describe("talker image composition", () => {
  it("keeps the theme's child while removing its guardian block", () => {
    const result = buildTalkImagePrompt({ designPrompt: "STYLE: flat\nYOUNG BEAR: red sweatshirt\nGUARDIAN BEAR:\nAn adult standing and watching.\nCOMPOSITION:\nwhite background", description: "Paws over ears, too loud" });
    expect(result).toContain("red sweatshirt");
    expect(result).not.toContain("An adult standing and watching.");
    expect(result).toContain("No guardian bear or passive adult observer");
    expect(result).toContain("Paws over ears, too loud");
  });
  it("preserves photographic style rather than turning real-world symbols into bears", () => {
    const result = buildTalkImagePrompt({ designType: "photo", description: "Glass of apple juice" });
    expect(result).toContain("photograph only");
    expect(result).toContain("If this theme depicts bears");
    expect(result).toContain("ONLY when the sentence explicitly requests an adult or active help");
  });
});