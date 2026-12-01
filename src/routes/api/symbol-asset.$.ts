import { createFileRoute } from "@tanstack/react-router";

import { isDemoViewerIdentity } from "@/lib/demo/sandboxPolicy";
import { demoStepAssetAllowed, isDemoStepThemeName } from "@elija-os/core/symbols/demoStepTheme";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { PUBLIC_DEMO_FAMILY_ID } from "@/server/publicDemo.server";

/**
 * Same-origin proxy for symbol assets.
 *
 * Why this exists: when the planner runs on a custom apex domain like
 * `https://elija.life`, the browser refuses to load images from
 * `https://*.supabase.co` because Supabase Storage's default CORS policy
 * blocks cross-origin fetches from arbitrary hosts. The Storage REST/JS API
 * does NOT expose a way to programmatically configure those CORS rules, so
 * we instead serve the bytes from our own origin via this route. The Worker
 * fetches the object using the service role and streams the bytes back —
 * the browser only ever sees a same-origin response, so CORS never applies.
 *
 * Path shape: `/api/symbol-asset/<storage-path>`
 *   e.g. `/api/symbol-asset/<familyId>/symbols/<setId>/<conceptId>/foo.webp`
 *
 * Security (Wave 7 · Batch B): the service role bypasses storage RLS, so this
 * route must re-impose it. Only the public demo tenant's folder is readable
 * anonymously — that content is synthetic and scrubbed by construction. Every
 * other family folder requires a valid bearer token whose user is a member of
 * that family (`is_family_member`, evaluated as the caller, not as admin).
 */

const BUCKET = "symbol-assets";
const MAX_AGE_SECONDS = 60 * 60 * 24; // 24h browser cache; symbols are immutable per upload
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
} as const;

/** Pure guard: `<familyId>/symbols/<rest>` → the owning family id, else null. */
export function familyIdFromStoragePath(storagePath: string): string | null {
  if (!storagePath || storagePath.includes("..") || storagePath.startsWith("/")) return null;
  const match = /^([0-9a-f-]{36})\/symbols\/.+$/i.exec(storagePath);
  return match ? match[1].toLowerCase() : null;
}

/** Pure guard: is this path anonymously readable? */
export function isPublicDemoAssetPath(storagePath: string): boolean {
  return familyIdFromStoragePath(storagePath) === PUBLIC_DEMO_FAMILY_ID;
}

/** Pure: `<family>/symbols/<setId>/<conceptId>/…` → ids, else null. */
export function setAndConceptFromStoragePath(
  storagePath: string,
): { setId: string; conceptId: string } | null {
  const match = /^[0-9a-f-]{36}\/symbols\/([0-9a-f-]{36})\/([0-9a-f-]{36})\//i.exec(storagePath);
  return match ? { setId: match[1].toLowerCase(), conceptId: match[2].toLowerCase() } : null;
}

/** Reads the (already authorised) token's identity claims — used only to ADD a restriction. */
function tokenIsDemoViewer(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return isDemoViewerIdentity({ email: payload.email, userMetadata: payload.user_metadata });
  } catch {
    return false;
  }
}

/** Public demo: a micro-step picture is only ever delivered from the Klar theme. */
async function demoStepPathBlocked(storagePath: string): Promise<boolean> {
  const ids = setAndConceptFromStoragePath(storagePath);
  if (!ids) return false;
  const db = supabaseAdmin as any;
  const [{ data: concept }, { data: set }] = await Promise.all([
    db.from("activity_concepts").select("parent_concept_id").eq("id", ids.conceptId).maybeSingle(),
    db.from("symbol_sets").select("name").eq("id", ids.setId).maybeSingle(),
  ]);
  return demoStepAssetAllowed({
    isDemo: true,
    isStep: Boolean(concept?.parent_concept_id),
    assetSetId: ids.setId,
    klarSetId: isDemoStepThemeName(set?.name) ? ids.setId : null,
  }) === false;
}

const demoFolderVerdicts = new Map<string, { blocked: boolean; at: number }>();
const DEMO_VERDICT_TTL_MS = 10 * 60 * 1000;

/** Demo folder guard, memoised per path so public demo images stay cheap. */
async function demoFolderStepBlocked(storagePath: string): Promise<boolean> {
  const hit = demoFolderVerdicts.get(storagePath);
  if (hit && Date.now() - hit.at < DEMO_VERDICT_TTL_MS) return hit.blocked;
  const blocked = await demoStepPathBlocked(storagePath).catch(() => false);
  if (demoFolderVerdicts.size > 2000) demoFolderVerdicts.clear();
  demoFolderVerdicts.set(storagePath, { blocked, at: Date.now() });
  return blocked;
}

function callerClient(token: string) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key, token };
}

/**
 * Authorization as the CALLER (never as admin).
 *
 * A path is readable when the caller belongs to the owning family, OR when a
 * non-deleted `symbol_assets` row with that exact `storage_path` is reachable
 * for them — which covers Theme Store forks: a fork shares the origin family's
 * storage_path by design (zero duplication), so a prefix-only check would 403
 * every installed symbol.
 */
async function callerCanReadPath(
  token: string,
  storagePath: string,
  familyId: string,
): Promise<boolean> {
  const cfg = callerClient(token);
  if (!cfg) return false;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(cfg.url, cfg.key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${cfg.token}` } },
    });
    const [member, reachable] = await Promise.all([
      client.rpc("is_family_member", { _family_id: familyId }),
      client.rpc("can_read_symbol_storage_path", { _path: storagePath }),
    ]);
    if (!member.error && member.data === true) return true;
    return !reachable.error && reachable.data === true;
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/symbol-asset/$")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const rawPath = params._splat ?? "";
        if (!rawPath) {
          return new Response("Missing path", { status: 400, headers: CORS });
        }
        const storagePath = decodeURIComponent(rawPath);
        const familyId = familyIdFromStoragePath(storagePath);
        if (!familyId) {
          return new Response("Forbidden", { status: 403, headers: CORS });
        }

        // Authorization: public demo folder is open; everything else needs a
        // session that can reach this exact object (own family, or a shared /
        // installed Theme Store asset row pointing at the same path).
        if (familyId !== PUBLIC_DEMO_FAMILY_ID) {
          const authHeader = request.headers.get("authorization") ?? "";
          const token = authHeader.toLowerCase().startsWith("bearer ")
            ? authHeader.slice(7).trim()
            : "";
          if (!token) {
            return new Response("Unauthorized", { status: 401, headers: CORS });
          }
          if (!(await callerCanReadPath(token, storagePath, familyId))) {
            return new Response("Forbidden", { status: 403, headers: CORS });
          }
          if (tokenIsDemoViewer(token) && (await demoStepPathBlocked(storagePath))) {
            return new Response("Forbidden", { status: 403, headers: CORS });
          }
        }

        // Public demo folder: a micro-step picture from any theme but Klar is
        // never delivered, even anonymously (verdicts cached per path).
        if (familyId === PUBLIC_DEMO_FAMILY_ID && (await demoFolderStepBlocked(storagePath))) {
          return new Response("Forbidden", { status: 403, headers: CORS });
        }



        // Optional ?w=400 for retroactive thumbnail of large/legacy AI images.
        const url = new URL(request.url);
        const widthParam = url.searchParams.get("w");
        const requestedWidth = widthParam ? Math.min(1024, Math.max(64, parseInt(widthParam, 10) || 0)) : 0;
        const transform = requestedWidth > 0
          ? { width: requestedWidth, height: requestedWidth, resize: "contain" as const, quality: 75 }
          : undefined;

        try {
          const { data, error } = await supabaseAdmin.storage
            .from(BUCKET)
            .download(storagePath, transform ? { transform } : undefined);
          if (error || !data) {
            return new Response("Not found", { status: 404, headers: CORS });
          }
          const arrayBuffer = await data.arrayBuffer();
          return new Response(arrayBuffer, {
            status: 200,
            headers: {
              "Content-Type": transform ? "image/webp" : data.type || "application/octet-stream",
              // Private folders are session-scoped: never let a shared cache
              // keep those bytes.
              "Cache-Control":
                familyId === PUBLIC_DEMO_FAMILY_ID
                  ? `public, max-age=${MAX_AGE_SECONDS}, immutable`
                  : `private, max-age=${MAX_AGE_SECONDS}, immutable`,
              ...CORS,
            },
          });
        } catch {
          return new Response("Proxy error", { status: 502, headers: CORS });
        }
      },
      OPTIONS: async () => {
        return new Response(null, {
          status: 204,
          headers: { ...CORS, "Access-Control-Max-Age": "86400" },
        });
      },
    },
  },
});
