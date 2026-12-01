import { describe, expect, it } from "vitest";

import {
  effectiveShell,
  isOverridableHost,
  parseSurface,
  readSurfaceParam,
  resolveSurface,
  surfaceFromHost,
} from "./hostSurface";

describe("surfaceFromHost", () => {
  it("maps marketing apex + www to public", () => {
    expect(surfaceFromHost("elija.life")).toBe("public");
    expect(surfaceFromHost("www.elija.life")).toBe("public");
    expect(surfaceFromHost("ELIJA.LIFE:443")).toBe("public");
    expect(surfaceFromHost("elija.lifestyyle.com")).toBe("public");
  });

  it("maps app + medo subdomains", () => {
    expect(surfaceFromHost("app.elija.life")).toBe("app");
    expect(surfaceFromHost("medo.elija.life")).toBe("medo");
  });

  it("falls back to app for unknown hosts (never leaks a public demo)", () => {
    expect(surfaceFromHost("weird.example.com")).toBe("app");
    expect(surfaceFromHost("")).toBe("app");
    expect(surfaceFromHost(null)).toBe("app");
  });
});

describe("isOverridableHost", () => {
  it("allows local + preview hosts", () => {
    expect(isOverridableHost("localhost:8080")).toBe(true);
    expect(isOverridableHost("127.0.0.1")).toBe(true);
    expect(isOverridableHost("id-preview--abc.lovable.app")).toBe(true);
  });

  it("rejects production hosts", () => {
    expect(isOverridableHost("elija.life")).toBe(false);
    expect(isOverridableHost("app.elija.life")).toBe(false);
  });
});

describe("resolveSurface", () => {
  it("honours ?surface= only on overridable hosts", () => {
    expect(resolveSurface({ host: "localhost:8080", search: "?surface=public" })).toBe("public");
    expect(resolveSurface({ host: "localhost:8080", search: "?surface=app" })).toBe("app");
    expect(resolveSurface({ host: "elija.life", search: "?surface=app" })).toBe("public");
    expect(resolveSurface({ host: "app.elija.life", search: "?surface=public" })).toBe("app");
  });

  it("defaults overridable hosts to the public demo (preview mirrors production)", () => {
    expect(resolveSurface({ host: "localhost:8080" })).toBe("public");
    expect(
      resolveSurface({ host: "id-preview--2eccc0ad-6d31-4784.lovable.app" }),
    ).toBe("public");
    expect(resolveSurface({ host: "2eccc0ad.lovableproject.com" })).toBe("public");
    expect(
      resolveSurface({
        host: "id-preview--2eccc0ad.lovable.app",
        searchParam: "app",
      }),
    ).toBe("app");
  });

  it("ignores garbage surface values", () => {
    expect(resolveSurface({ host: "localhost", search: "?surface=hacker" })).toBe("public");
  });
});

describe("helpers", () => {
  it("parses surfaces", () => {
    expect(parseSurface("Public")).toBe("public");
    expect(parseSurface("nope")).toBeNull();
    expect(parseSurface(undefined)).toBeNull();
  });

  it("reads the surface query param", () => {
    expect(readSurfaceParam("?a=1&surface=public")).toBe("public");
    expect(readSurfaceParam("surface=medo")).toBe("medo");
    expect(readSurfaceParam("?a=1")).toBeNull();
    expect(readSurfaceParam(null)).toBeNull();
  });

  it("collapses medo onto the app shell until it ships", () => {
    expect(effectiveShell("medo")).toBe("app");
    expect(effectiveShell("app")).toBe("app");
    expect(effectiveShell("public")).toBe("public");
  });
});
