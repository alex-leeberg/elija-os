import { describe, expect, it } from "vitest";
import { classifyGatewayFailure, retryDelaySeconds } from "./gatewayFailure";

describe("classifyGatewayFailure", () => {
  it("stops the whole batch when credits or policy block the call", () => {
    for (const status of [402, 403]) {
      const failure = classifyGatewayFailure(status, "no credits");
      expect(failure.kind).toBe("blocked");
      expect(failure.abortBatch).toBe(true);
      expect(failure.retry).toBe(false);
    }
  });

  it("retries only rate limits and upstream errors", () => {
    for (const status of [429, 500, 503]) {
      const failure = classifyGatewayFailure(status);
      expect(failure.kind).toBe("retryable");
      expect(failure.retry).toBe(true);
      expect(failure.abortBatch).toBe(false);
    }
  });

  it("treats a bad request as our bug and never retries it", () => {
    const failure = classifyGatewayFailure(400, "schema invalid");
    expect(failure.kind).toBe("request");
    expect(failure.retry).toBe(false);
    expect(failure.abortBatch).toBe(false);
    expect(failure.detail).toContain("schema");
  });

  it("honours Retry-After but caps the wait", () => {
    expect(retryDelaySeconds("7")).toBe(7);
    expect(retryDelaySeconds("900")).toBe(30);
    expect(retryDelaySeconds(null)).toBe(3);
    expect(retryDelaySeconds("nonsense")).toBe(3);
  });
});
