/**
 * The ONLY place in the app allowed to talk to the AI gateway.
 *
 * Every request body is pseudonymized first (child names → {{child}},
 * other people → {{person_N}}, phone/e-mail/address masked). The JSON answer
 * gets the real names restored before any caller sees it. Guarded by
 * `scripts/lint-ai-egress.test.ts`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  buildPseudonymMap,
  countShieldReplacements,
  pseudonymizeDeep,
  restoreDeep,
  type PseudonymMap,
} from "@elija-os/core/privacy/aiPseudonymize";

export const AI_CHAT_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
export const AI_EMBED_URL = "https://ai.gateway.lovable.dev/v1/embeddings";
export const AI_IMAGE_URL = "https://ai.gateway.lovable.dev/v1/images/generations";

const CACHE_MS = 5 * 60 * 1000;
let cache: { at: number; map: PseudonymMap } | null = null;

/** All known child + contact names across tenants — stripping more is always safe. */
async function loadFamilyNames(familyId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [kids, contacts, carers, terms] = await Promise.all([
    supabaseAdmin.from("child_profiles").select("display_name").eq("family_id", familyId),
    supabaseAdmin.from("social_contacts").select("display_name").eq("family_id", familyId),
    supabaseAdmin.from("caregiver_profiles").select("display_name").eq("family_id", familyId),
    supabaseAdmin.from("privacy_protected_terms").select("term").eq("family_id", familyId),
  ]);
  return {
    childNames: (kids.data ?? []).map((r: any) => r.display_name),
    personNames: [...(contacts.data ?? []), ...(carers.data ?? [])].map((r: any) => r.display_name),
    protectedTerms: (terms.data ?? []).map((r: any) => r.term),
  };
}

const famCache = new Map<string, { at: number; map: PseudonymMap }>();

/** Own family's names always complete (no row limit), plus the global list. */
async function loadMap(familyId: string | null): Promise<PseudonymMap> {
  const global = await loadGlobalMap();
  if (!familyId) return global;
  const hit = famCache.get(familyId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.map;
  try {
    const own = await loadFamilyNames(familyId);
    const g = globalInput ?? { childNames: [], personNames: [], protectedTerms: [] };
    const map = buildPseudonymMap({
      childNames: [...own.childNames, ...g.childNames],
      personNames: [...own.personNames, ...g.personNames],
      protectedTerms: [...own.protectedTerms, ...g.protectedTerms],
    });
    famCache.set(familyId, { at: Date.now(), map });
    return map;
  } catch (err) {
    console.error("[aiGateway] family name load failed, using global map", err);
    return hit?.map ?? global;
  }
}

let globalInput: { childNames: string[]; personNames: string[]; protectedTerms: string[] } | null = null;

async function loadGlobalMap(): Promise<PseudonymMap> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.map;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { fetchAllRows } = await import("@/server/fetchAllRows");
    const [kids, contacts, carers, terms] = await Promise.all([
      fetchAllRows<{ display_name: string }>((f, t) => supabaseAdmin.from("child_profiles").select("display_name").order("id").range(f, t)),
      fetchAllRows<{ display_name: string }>((f, t) => supabaseAdmin.from("social_contacts").select("display_name").order("id").range(f, t)),
      fetchAllRows<{ display_name: string }>((f, t) => supabaseAdmin.from("caregiver_profiles").select("display_name").order("id").range(f, t)),
      fetchAllRows<{ term: string }>((f, t) => supabaseAdmin.from("privacy_protected_terms").select("term").order("id").range(f, t)),
    ]);
    globalInput = {
      childNames: (kids.data ?? []).map((r) => r.display_name),
      personNames: [...(contacts.data ?? []), ...(carers.data ?? [])].map((r) => r.display_name),
      protectedTerms: (terms.data ?? []).map((r) => r.term),
    };
    const map = buildPseudonymMap(globalInput);
    cache = { at: Date.now(), map };
    return map;
  } catch (err) {
    console.error("[aiGateway] name map load failed, using last known map", err);
    return cache?.map ?? buildPseudonymMap({});
  }
}

export type AiShieldContext = {
  /** Family the call runs for. Enables pause/wallet guard + daily counter. */
  familyId?: string | null;
  /** Fixed-price slug (see pricing/fishRates). Free slugs never touch the wallet. */
  moduleSlug?: string;
  /** "user" → 402 hibernation payload; "cron" → quiet failed Response. */
  trigger?: "user" | "cron";
  /** The request carries document text (counts as one anonymised document). */
  document?: boolean;
  /** Required when familyId is null: explicitly family-free work. */
  purpose?: "science" | "system";
};

function berlinDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}

async function bumpShield(familyId: string, c: { names: number; contacts: number; documents: number; blocked: number }) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).rpc("bump_privacy_shield", {
      p_family_id: familyId,
      p_day: berlinDay(),
      p_names: c.names,
      p_contacts: c.contacts,
      p_documents: c.documents,
      p_blocked: c.blocked,
    });
  } catch (err) {
    console.error("[aiGateway] shield counter failed", err);
  }
}

/** Pause + wallet check BEFORE a single byte leaves. Returns a blocking Response or null. */
async function preflight(ctx: AiShieldContext): Promise<Response | null> {
  if (!ctx.familyId) return null;
  const { isAiPaused, getWalletBalance } = await import("@/server/aiBudget.server");
  const { fixedFishFor } = await import("@elija-os/core/pricing/fishRates");
  let reason: "ai-paused" | "empty-wallet" | null = null;
  if (await isAiPaused(ctx.familyId)) reason = "ai-paused";
  else if (ctx.moduleSlug) {
    const price = fixedFishFor(ctx.moduleSlug);
    if (price > 0 && (await getWalletBalance(ctx.familyId)) < price) reason = "empty-wallet";
  }
  if (!reason) return null;
  await bumpShield(ctx.familyId, { names: 0, contacts: 0, documents: 0, blocked: 1 });
  if (reason === "empty-wallet" && ctx.trigger === "user") {
    const { throwIfHibernating } = await import("@/server/hibernationResponse.server");
    await throwIfHibernating(ctx.familyId, { ok: false, reason: "empty-wallet" });
  }
  return new Response(JSON.stringify({ error: reason }), {
    status: reason === "ai-paused" ? 423 : 402,
    headers: { "Content-Type": "application/json" },
  });
}

/** Drop-in replacement for `fetch(<gateway url>, init)`. */
export async function aiGatewayFetch(
  url: string,
  init: RequestInit = {},
  ctx: AiShieldContext,
): Promise<Response> {
  if (!ctx || (!ctx.familyId && !ctx.purpose)) {
    throw new Error("aiGatewayFetch: familyId or explicit purpose required");
  }
  const blocked = await preflight(ctx);
  if (blocked) return blocked;
  const map = await loadMap(ctx.familyId ?? null);
  let body = init.body;
  if (typeof body === "string") {
    try {
      const raw = body;
      body = JSON.stringify(pseudonymizeDeep(JSON.parse(raw), map));
      if (ctx.familyId) {
        const c = countShieldReplacements(raw, body);
        void bumpShield(ctx.familyId, { ...c, documents: ctx.document ? 1 : 0, blocked: 0 });
      }
    } catch {
      // Non-JSON body: refuse to send it raw.
      throw new Error("aiGatewayFetch: request body must be JSON");
    }
  }
  const res = await fetch(url, { ...init, body });
  const text = await res.text();
  let out = text;
  try {
    out = JSON.stringify(restoreDeep(JSON.parse(text), map));
  } catch {
    /* not JSON (error page) — pass through */
  }
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response(out, { status: res.status, statusText: res.statusText, headers });
}

/** Drop the cached name map so newly protected words apply immediately. */
export function invalidateAiNameMap() {
  cache = null;
  famCache.clear();
}
