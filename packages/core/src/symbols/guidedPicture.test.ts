import { describe, expect, it } from "vitest";

import { announcementFor, pictureDoorsFor } from "./guidedPicture";

describe("pictureDoorsFor", () => {
  it("leads with camera and photo library for own-photo themes, AI last", () => {
    expect(pictureDoorsFor("personal_photo").order).toEqual(["camera", "library", "generate"]);
    expect(pictureDoorsFor("personal_photo").primary).not.toContain("generate");
  });
  it("leads with AI generation for AI themes, camera last", () => {
    expect(pictureDoorsFor("ai_based").order).toEqual(["generate", "library", "camera"]);
    expect(pictureDoorsFor(null).primary).toEqual(["generate"]);
  });
});

describe("announcementFor", () => {
  it("builds the German announcement from the name", () => {
    expect(announcementFor("Knete spielen", "de")).toBe("Jetzt Knete spielen.");
  });
  it("is empty without a name and drops trailing punctuation", () => {
    expect(announcementFor("  ", "de")).toBe("");
    expect(announcementFor("Baden!", "en")).toBe("Now: Baden.");
  });
});
