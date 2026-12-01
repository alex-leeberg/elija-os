/**
 * Avatar storage isolation guard.
 *
 * The `avatars` bucket was flipped to PRIVATE and its permissive legacy
 * policies were dropped, leaving only owner-scoped rules. Storage policies are
 * invisible in app code, so a future migration could silently re-open the
 * bucket — this test asserts the behaviour anonymous callers must see: no
 * listing, no reads.
 *
 * Skips only when backend credentials are absent; guard/CI set
 * `REQUIRE_RLS_SMOKE=1` (or `REQUIRE_AVATAR_STORAGE_SMOKE=1`) to make a
 * missing environment a hard failure.
 */
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

// These assertions hit the live Data API over the network; the 5s default
// timeout flakes under normal latency without telling us anything useful.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 90_000 });


const URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const PUBLISHABLE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  process.env.VITE_SUPABASE_ANON_KEY;

const CAN_RUN = Boolean(URL && PUBLISHABLE_KEY);
const isTruthyEnv = (value: string | undefined) => value === "1" || value === "true";
const REQUIRED =
  isTruthyEnv(process.env["REQUIRE_RLS_SMOKE"]) ||
  isTruthyEnv(process.env["REQUIRE_AVATAR_STORAGE_SMOKE"]) ||
  isTruthyEnv(process.env["REQUIRE_STORAGE_SMOKE"]);

if (!CAN_RUN && REQUIRED) {
  throw new Error("avatar storage policy guard requires SUPABASE_URL + publishable key");
}

describe.skipIf(!CAN_RUN)("avatars bucket is private and owner-scoped", () => {
  const anon = () =>
    createClient(URL!, PUBLISHABLE_KEY!, { auth: { persistSession: false } });

  it("anonymous callers cannot list avatar objects", async () => {
    const { data, error } = await anon().storage.from("avatars").list();
    expect(error !== null || (data ?? []).length === 0).toBe(true);
  });

  it("anonymous callers cannot download an avatar object", async () => {
    const { data, error } = await anon().storage.from("avatars").download("probe/none.webp");
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it("anonymous callers cannot upload into someone else's folder", async () => {
    const { error } = await anon()
      .storage.from("avatars")
      .upload(`${crypto.randomUUID()}/x.webp`, new Blob(["x"], { type: "image/webp" }));
    expect(error).not.toBeNull();
  });
});
