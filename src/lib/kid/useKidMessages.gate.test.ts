import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { kidMessagesEnabled, showKidMessagesOnTimeline } from "./useKidMessages";
describe("kid message gate", () => {
  it("plan days never show talker messages", () => {
    expect(showKidMessagesOnTimeline("plan", false)).toBe(false);
    expect(showKidMessagesOnTimeline("live", false)).toBe(false);
    expect(showKidMessagesOnTimeline("live", true)).toBe(true);
  });
  it("no family id means no loading", () => {
    expect(kidMessagesEnabled(null)).toBe(false);
    expect(kidMessagesEnabled("")).toBe(false);
    expect(kidMessagesEnabled("fam")).toBe(true);
  });
});
