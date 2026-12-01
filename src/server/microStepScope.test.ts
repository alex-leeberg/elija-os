/**
 * Micro-steps are not activities of their own: their public/private status must
 * follow the parent activity. A step that was retired once (like the third
 * "brush teeth" step) has to come back as standard the moment its parent is
 * standard again — otherwise it silently disappears from the Demo.
 *
 * Guard test on the source, because the sync talks to the database directly.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "src/server/conceptScope.server.ts"), "utf8");

describe("syncMicroStepScope", () => {
  const fn = source.slice(source.indexOf("export async function syncMicroStepScope"));

  it("lifts a step back to standard when the parent is standard", () => {
    expect(fn).toContain("is_canonical: true");
    expect(fn).toContain("retired_at: null");
  });

  it("treats a pending_retire parent as still standard", () => {
    expect(fn).toContain('parentScope?.status === "pending_retire"');
  });

  it("never breaks the save it is attached to", () => {
    expect(fn).toContain("try {");
    expect(fn).toContain("catch");
  });
});
