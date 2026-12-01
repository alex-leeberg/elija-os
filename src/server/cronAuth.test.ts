import { describe, it, expect } from "vitest";

import { evaluateCronAuth, secretsMatch } from "./cronAuth.server";

describe("secretsMatch", () => {
  it("matches identical secrets", () => {
    expect(secretsMatch("s3cret", "s3cret")).toBe(true);
  });

  it("rejects different secrets of equal length", () => {
    expect(secretsMatch("s3cret", "s3crEt")).toBe(false);
  });

  it("rejects different lengths", () => {
    expect(secretsMatch("short", "longer-secret")).toBe(false);
  });

  it("rejects empty or missing values", () => {
    expect(secretsMatch(null, "x")).toBe(false);
    expect(secretsMatch("x", null)).toBe(false);
    expect(secretsMatch("", "")).toBe(false);
  });
});

describe("evaluateCronAuth", () => {
  it("503s when no secret is configured at all", () => {
    expect(evaluateCronAuth("anything", [null, undefined, ""])).toEqual({
      ok: false,
      status: 503,
      error: "cron-secret-not-configured",
    });
  });

  it("401s when the header is missing", () => {
    expect(evaluateCronAuth(null, ["env-secret"])).toEqual({
      ok: false,
      status: 401,
      error: "unauthorized",
    });
  });

  it("401s on a wrong header", () => {
    expect(evaluateCronAuth("nope", ["env-secret"]).status).toBe(401);
  });

  it("accepts the env secret", () => {
    expect(evaluateCronAuth("env-secret", ["env-secret", null]).ok).toBe(true);
  });

  it("accepts the runtime-config secret as a fallback", () => {
    expect(evaluateCronAuth("db-secret", [null, "db-secret"]).ok).toBe(true);
  });
});
