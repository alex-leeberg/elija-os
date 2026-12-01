/** Public activity catalogue read (anon, via a narrow security-definer projection). */
import { createServerFn } from "@tanstack/react-start";
import { withSlugs, type CatalogActivity } from "@elija-os/core/catalog/activityCatalog";

export type PublicCatalogActivity = CatalogActivity & { slug: string };

async function load(): Promise<PublicCatalogActivity[]> {
  const { createClient } = await import("@supabase/supabase-js");
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const db = createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: key.startsWith("sb_") ? {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    } : undefined,
  });
  const { data, error } = await (db as any).rpc("public_activity_catalog");
  if (error) { console.error("[catalog] load failed", error.message); return []; }
  return withSlugs((data ?? []) as CatalogActivity[]);
}

export const fetchActivityCatalog = createServerFn({ method: "GET" }).handler(async () => load());

export const fetchActivityBySlug = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => ({ slug: String(d.slug).slice(0, 120) }))
  .handler(async ({ data }) => {
    const list = await load();
    const activity = list.find((a) => a.slug === data.slug) ?? null;
    const related = activity ? list.filter((a) => a.key !== activity.key && a.category === activity.category && a.art.Klar).slice(0, 8) : [];
    return { activity, related };
  });
