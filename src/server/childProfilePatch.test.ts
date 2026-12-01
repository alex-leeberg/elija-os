import { describe, expect, it } from "vitest";

import { buildChildProfilePatch } from "./childProfile.server";
import type { ChildProfile } from "./childProfile.server";

const existing: ChildProfile = {
  id: "p1",
  familyId: "f1",
  displayName: "Elija",
  photoPath: null,
  pronouns: "er/ihm",
  biologicalSex: "male",
  dateOfBirth: "2018-09-14",
  diagnosis: "Autismus (Stufe 2)",
  sensoryProfile: "sucht Druck",
  communicationStyle: "kurze Sätze",
  interests: "Autos",
  triggers: "laute Räume",
  calmingStrategies: "Decke",
  rulesOfEngagement: "keine Überraschungen",
  freeformNotes: "Notiz",
  updatedAt: "2026-09-01T00:00:00Z",
};

describe("buildChildProfilePatch", () => {
  it("keeps every stored field when only the photo is sent", () => {
    const patch = buildChildProfilePatch(existing, { photoPath: "fam/photo.jpg" });
    expect(patch.photo_path).toBe("fam/photo.jpg");
    expect(patch.display_name).toBe("Elija");
    expect(patch.pronouns).toBe("er/ihm");
    expect(patch.biological_sex).toBe("male");
    expect(patch.date_of_birth).toBe("2018-09-14");
    expect(patch.diagnosis).toBe("Autismus (Stufe 2)");
    expect(patch.sensory_profile).toBe("sucht Druck");
    expect(patch.communication_style).toBe("kurze Sätze");
    expect(patch.interests).toBe("Autos");
    expect(patch.triggers).toBe("laute Räume");
    expect(patch.calming_strategies).toBe("Decke");
    expect(patch.rules_of_engagement).toBe("keine Überraschungen");
    expect(patch.freeform_notes).toBe("Notiz");
  });

  it("clears a field only when it is explicitly sent empty", () => {
    const patch = buildChildProfilePatch(existing, { triggers: "", diagnosis: null });
    expect(patch.triggers).toBeNull();
    expect(patch.diagnosis).toBeNull();
    expect(patch.interests).toBe("Autos");
  });

  it("updates sent fields and trims them", () => {
    const patch = buildChildProfilePatch(existing, { interests: "  Züge  ", dateOfBirth: null });
    expect(patch.interests).toBe("Züge");
    expect(patch.date_of_birth).toBeNull();
  });

  it("falls back to defaults for a brand-new profile", () => {
    const patch = buildChildProfilePatch(null, {});
    expect(patch.pronouns).toBeNull();
    expect(patch.biological_sex).toBeNull();
    expect(typeof patch.display_name).toBe("string");
  });
});
