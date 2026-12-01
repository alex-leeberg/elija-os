import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  row: null as { body: string; metadata: Record<string, unknown> } | null,
  resolve: vi.fn(), settings: vi.fn(), signed: vi.fn(), eq: vi.fn(),
}));
vi.mock("./plannerSync.server", () => ({ getVerifiedAdminFamily: async () => ({ familyId: "own-family" }) }));
vi.mock("./childProfile.server", () => ({ getActiveChildProfile: vi.fn() }));
vi.mock("./familyMembers.server", () => ({ resolveAvatarUrl: vi.fn() }));
vi.mock("./dayRollover.server", () => ({ resolveFamilyLiveDay: vi.fn() }));
vi.mock("./voice.server", () => ({ existingChildSentenceClips: mocks.resolve, readVoiceSettings: mocks.settings, signed: mocks.signed }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => {
    const query = {
      select: () => query,
      eq: (...args: unknown[]) => { mocks.eq(...args); return query; },
      maybeSingle: async () => ({ data: mocks.row }),
    };
    return query;
  } },
}));
import { getKidMessageAudio } from "./kidMessages.server";

describe("parent chat audio uses the shared sentence resolver", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.settings.mockResolvedValue({ voiceEnabled: false, childTalker: true });
    mocks.resolve.mockResolvedValue([{ url: "full-recording" }]);
    mocks.row = { body: "„Ich möchte Wasser trinken.“", metadata: { source: "kid_talker", kind: "want", label: "Wasser trinken" } };
  });
  it("finds a full recording for an old message without audio metadata, even when kid sound is off", async () => {
    expect(await getKidMessageAudio("session", "message-id")).toEqual({ url: "full-recording", urls: ["full-recording"] });
    expect(mocks.resolve).toHaveBeenCalledWith("own-family", { text: "Ich möchte Wasser trinken.", kind: "want", label: "Wasser trinken", locale: "de" }, { voiceEnabled: false, childTalker: true });
    expect(mocks.eq).toHaveBeenCalledWith("family_id", "own-family");
  });
  it("does not blindly replay legacy modular keys", async () => {
    if (mocks.row) mocks.row.metadata['voice_clip_keys'] = ["old-carrier", "old-label"];
    expect((await getKidMessageAudio("session", "message-id")).urls).toEqual(["full-recording"]);
    expect(mocks.signed).not.toHaveBeenCalled();
  });
  it("keeps unrelated or missing messages outside the audio resolver", async () => {
    mocks.row = null;
    expect(await getKidMessageAudio("session", "foreign-id")).toEqual({ url: null, urls: [] });
    mocks.row = { body: "private text", metadata: { source: "other" } };
    expect(await getKidMessageAudio("session", "other-id")).toEqual({ url: null, urls: [] });
    expect(mocks.resolve).not.toHaveBeenCalled();
  });
});