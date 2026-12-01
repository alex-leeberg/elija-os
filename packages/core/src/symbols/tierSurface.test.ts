import { describe, expect, it } from "vitest";

import { tierSurface } from "./tierSurface";

describe("tierSurface", () => {
  it("gives Official the glossy, glowing treatment", () => {
    const official = tierSurface("official");
    expect(official.glossy).toBe(true);
    expect(official.surface).toContain("--tier-official");
    expect(official.surface).toContain("--tier-official-glow");
  });

  it("tints Community green without the curated gloss", () => {
    const community = tierSurface("community");
    expect(community.glossy).toBe(false);
    expect(community.surface).toContain("--tier-community");
    expect(community.surface).not.toContain("--tier-official");
  });

  it("keeps Private quiet and falls back for unknown tiers", () => {
    const priv = tierSurface("private");
    expect(priv.surface).toContain("--tier-private");
    expect(tierSurface(null)).toBe(priv);
    expect(tierSurface("nonsense")).toBe(priv);
  });

  it("gives every tier a non-empty, distinct surface with depth", () => {
    const surfaces = (["official", "community", "private"] as const).map((t) => tierSurface(t));
    for (const s of surfaces) {
      expect(s.surface.trim().length).toBeGreaterThan(20);
      expect(s.surface).toContain("shadow-");
      expect(s.surface).toContain("ring-1");
      expect(s.muted).toContain("text-");
      expect(s.inset).toContain("bg-");
    }
    expect(new Set(surfaces.map((s) => s.surface)).size).toBe(3);
  });

  it("never emits hardcoded hex colors", () => {
    for (const tier of ["official", "community", "private"] as const) {
      const s = tierSurface(tier);
      expect(`${s.surface} ${s.muted} ${s.inset}`).not.toMatch(/#[0-9a-f]{3,8}/i);
    }
  });
});
