import { describe, expect, it } from "vitest";

import { sanitizeAdminRoute } from "./lastAdminRoute";

describe("sanitizeAdminRoute", () => {
  it("keeps parent shell paths including search", () => {
    expect(sanitizeAdminRoute("/admin/live?view=kid")).toBe("/admin/live?view=kid");
    expect(sanitizeAdminRoute("/admin")).toBe("/admin");
  });

  it("rejects public and foreign destinations", () => {
    expect(sanitizeAdminRoute("/")).toBeNull();
    expect(sanitizeAdminRoute("/science")).toBeNull();
    expect(sanitizeAdminRoute("//evil.com")).toBeNull();
    expect(sanitizeAdminRoute("/\\evil.com")).toBeNull();
    expect(sanitizeAdminRoute("https://evil.com/admin")).toBeNull();
    expect(sanitizeAdminRoute("/administration")).toBeNull();
    expect(sanitizeAdminRoute(null)).toBeNull();
    expect(sanitizeAdminRoute("  ")).toBeNull();
  });
});
