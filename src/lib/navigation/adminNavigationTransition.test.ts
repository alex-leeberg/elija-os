import { describe, expect, it } from "vitest";

import {
  isPrimarySectionChange,
  resolveAdminPrimarySection,
} from "./adminNavigationTransition";

describe("admin primary navigation transitions", () => {
  it("groups every parent destination under one of the four stable markers", () => {
    expect(resolveAdminPrimarySection("/admin/live")).toBe("live");
    expect(resolveAdminPrimarySection("/admin/plan/templates")).toBe("plan");
    expect(resolveAdminPrimarySection("/admin/timeline")).toBe("brain");
    expect(resolveAdminPrimarySection("/admin/documents")).toBe("settings");
  });

  it("only starts a full content transition between primary sections", () => {
    expect(isPrimarySectionChange("/admin/live", "/admin/plan")).toBe(true);
    expect(isPrimarySectionChange("/admin/plan", "/admin/plan/templates")).toBe(false);
    expect(isPrimarySectionChange("/admin/settings", "/admin/settings?section=locale")).toBe(false);
  });
});