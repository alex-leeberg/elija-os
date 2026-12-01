/**
 * Content translation (activities, micro steps, routines, talker sentences).
 * Display-only layer: never touches source rows, plans, energy or history.
 * Manual corrections are never overwritten (`needsTranslation`).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  buildTranslationIndex,
  needsTranslation,
  sourceHash,
  translationKey,
  type ContentTranslation,
  type TranslationRow,
} from "@elija-os/core/i18n/localizedContent";
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import { fetchAllRows, fetchByIds } from "@/server/fetchAllRows";

export type TranslateItem = {
  entityType: string;
  entityId: string;
  field: string;
  text: string;
  sourceLocale?: string;
};

const LANG: Record<string, string> = { en: "English", de: "German" };

/** One batched AI call; returns `null` per item it could not translate. */
export async function translateBatch(
  items: TranslateItem[],
  targetLocale: string,
  ctx: { familyId: string | null; purpose?: string },
): Promise<Array<string | null>> {
  if (!items.length) return [];
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("translate: LOVABLE_API_KEY missing");
  const system = `You translate short UI texts of a visual day planner for an autistic child and their parents into ${LANG[targetLocale] ?? targetLocale}.
Keep them as short, concrete and friendly as the source. Keep emojis and placeholders like {{child}} unchanged. Do not add punctuation the source lacks.
Return ONLY {"t":[...]} with one string per input, same order.`;
  const res = await aiGatewayFetch(
    AI_CHAT_URL,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-3.8-flash",
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify(items.map((i) => i.text)) },
        ],
        response_format: { type: "json_object" },
      }),
    },
    { familyId: ctx.familyId, purpose: ctx.purpose ?? "content-translation", trigger: "system" } as any,
  );
  if (!res.ok) throw new Error(`translate-failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  let out: unknown = [];
  try {
    out = (JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as { t?: unknown }).t;
  } catch {
    out = [];
  }
  const arr = Array.isArray(out) ? out : [];
  return items.map((_, i) => (typeof arr[i] === "string" && (arr[i] as string).trim() ? (arr[i] as string).trim() : null));
}

async function admin(): Promise<any> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

/** Canonical (shared) vocabulary keys among `keys`. */
export async function canonicalKeys(keys: readonly string[]): Promise<Set<string>> {
  const uniq = Array.from(new Set(keys.filter(Boolean)));
  if (!uniq.length) return new Set();
  const { data } = await (await admin())
    .from("concept_registry")
    .select("concept_key")
    .eq("is_canonical", true)
    .is("retired_at", null)
    .in("concept_key", uniq);
  return new Set(((data ?? []) as any[]).map((r) => r.concept_key as string));
}

/** Languages in use in a family: parent profiles + kid view language. */
export async function familyLocales(familyId: string): Promise<string[]> {
  const db = await admin();
  const [{ data: roles }, { data: settings }] = await Promise.all([
    db.from("user_roles").select("user_id").eq("family_id", familyId).limit(50),
    db.from("family_settings").select("kid_locale").eq("family_id", familyId).maybeSingle(),
  ]);
  const ids = ((roles ?? []) as any[]).map((r) => r.user_id).filter(Boolean);
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("locale").in("id", ids)
    : { data: [] };
  const out = new Set<string>(["de"]);
  for (const p of (profiles ?? []) as any[]) if (p.locale) out.add(String(p.locale).slice(0, 2));
  if (settings?.kid_locale) out.add(String(settings.kid_locale).slice(0, 2));
  return [...out];
}

async function familyDecision(familyId: string, targetLocale: string) {
  const { decideTranslation } = await import("@elija-os/core/i18n/translationPolicy");
  const { isAiPaused } = await import("@/server/aiBudget.server");
  const [locales, paused] = await Promise.all([familyLocales(familyId), isAiPaused(familyId)]);
  return decideTranslation({ scope: "family", sourceLocale: "de", targetLocale, familyLocales: locales, familyAiPaused: paused });
}

/**
 * Shared (canon) activities: translated on system cost, never blocked by a
 * family's AI pause. Writes canon rows (family_id NULL) and the registry's
 * English label. `keys` limits the run; omitted = every canon key missing one.
 */
export async function translateCanonConcepts(
  targetLocale = "en",
  opts: { keys?: readonly string[]; limit?: number } = {},
): Promise<{ written: number; pending: number }> {
  try {
    const db = await admin();
    const q = fetchAllRows((f: number, t: number) => {
      let r = db.from("concept_registry").select("concept_key, label_de, origin_family_id").eq("is_canonical", true).is("retired_at", null);
      if (opts.keys?.length) r = r.in("concept_key", [...opts.keys]);
      return r.order("concept_key").range(f, t);
    });
    const [{ data: reg }, { data: existing }] = await Promise.all([
      q,
      fetchAllRows((f: number, t: number) => db.from("content_translations").select("entity_type, entity_id, field, locale, text, source_hash, status, family_id").is("family_id", null).eq("entity_type", "activity_concept").eq("locale", targetLocale).order("id").range(f, t)),
    ]);
    const regRows = (reg ?? []) as any[];
    const keys = regRows.map((r) => r.concept_key as string);
    const { data: concepts } = keys.length
      ? await fetchByIds(keys, (chunk: string[], f: number, t: number) => db.from("activity_concepts").select("concept_key, label, activity_prompt, family_id").in("concept_key", chunk).eq("is_deleted", false).order("id").range(f, t))
      : { data: [] };
    const all: TranslateItem[] = [];
    for (const r of regRows) {
      const rows = ((concepts ?? []) as any[]).filter((c) => c.concept_key === r.concept_key);
      const origin = rows.find((c) => c.family_id === r.origin_family_id) ?? rows[0];
      const label = (origin?.label ?? r.label_de ?? "").trim();
      if (label) all.push({ entityType: "activity_concept", entityId: r.concept_key, field: "label", text: label });
      if (origin?.activity_prompt?.trim()) all.push({ entityType: "activity_concept", entityId: r.concept_key, field: "prompt", text: origin.activity_prompt });
    }
    const index = buildTranslationIndex((existing ?? []) as TranslationRow[]);
    const todo = all.filter((it) => needsTranslation(index.get(translationKey(it.entityType, it.entityId, it.field))?.find((t) => t.locale === targetLocale), it.text));
    const batch = todo.slice(0, opts.limit ?? 40);
    if (!batch.length) return { written: 0, pending: 0 };
    const texts = await translateBatch(batch, targetLocale, { familyId: null, purpose: "system" });
    const now = new Date().toISOString();
    const rows = batch
      .map((it, i) => ({ it, text: texts[i] }))
      .filter((r) => r.text)
      .map(({ it, text }) => ({
        family_id: null,
        entity_type: it.entityType,
        entity_id: it.entityId,
        field: it.field,
        locale: targetLocale,
        text: text as string,
        source_hash: sourceHash(it.text),
        status: "auto",
        updated_at: now,
      }));
    if (rows.length) {
      const { error } = await db.from("content_translations").upsert(rows, { onConflict: "family_id,entity_type,entity_id,field,locale" });
      if (error) throw error;
      if (targetLocale === "en") {
        for (const r of rows.filter((x) => x.field === "label")) {
          await db.from("concept_registry").update({ label_en: r.text }).eq("concept_key", r.entity_id);
        }
      }
    }
    return { written: rows.length, pending: todo.length - batch.length };
  } catch (err) {
    console.error("[contentTranslate] canon translation paused", err);
    return { written: 0, pending: 0 };
  }
}

/**
 * Translate what needs it and upsert as `auto`. Errors are logged, never thrown.
 * Shared activities are handed to the system translator; family texts only
 * run when the family uses the target language and its AI is not paused.
 */
export async function translateAndStore(
  db: any,
  familyId: string,
  items: TranslateItem[],
  targetLocale = "en",
): Promise<{ written: number; skipped: number; paused?: boolean; reason?: string }> {
  try {
    const canon = await canonicalKeys(items.filter((i) => i.entityType === "activity_concept").map((i) => i.entityId));
    let canonWritten = 0;
    if (canon.size) canonWritten = (await translateCanonConcepts(targetLocale, { keys: [...canon] })).written;
    const own = items.filter((i) => !(i.entityType === "activity_concept" && canon.has(i.entityId)));
    if (!own.length) return { written: canonWritten, skipped: items.length - canonWritten };
    const decision = await familyDecision(familyId, targetLocale);
    if (decision.payer === "skip") {
      return { written: canonWritten, skipped: own.length, paused: decision.reason === "ai-paused", reason: decision.reason };
    }
    items = own;
    const todo: TranslateItem[] = [];
    for (const it of items.filter((i) => i.text?.trim() && (i.sourceLocale ?? "de") !== targetLocale)) {
      const { data } = await db
        .from("content_translations")
        .select("locale, text, source_hash, status")
        .eq("entity_type", it.entityType)
        .eq("entity_id", it.entityId)
        .eq("field", it.field)
        .eq("locale", targetLocale)
        .or(`family_id.eq.${familyId},family_id.is.null`)
        .order("family_id", { ascending: true, nullsFirst: false })
        .limit(1);
      const row = Array.isArray(data) ? data[0] : null;
      const existing: ContentTranslation | undefined = row
        ? { locale: row.locale, text: row.text, sourceHash: row.source_hash, status: row.status }
        : undefined;
      if (needsTranslation(existing, it.text)) todo.push(it);
    }
    if (!todo.length) return { written: 0, skipped: items.length };
    const texts = await translateBatch(todo, targetLocale, { familyId });
    const rows = todo
      .map((it, i) => ({ it, text: texts[i] }))
      .filter((r) => r.text)
      .map(({ it, text }) => ({
        family_id: familyId,
        entity_type: it.entityType,
        entity_id: it.entityId,
        field: it.field,
        locale: targetLocale,
        text: text as string,
        source_hash: sourceHash(it.text),
        status: "auto",
        updated_at: new Date().toISOString(),
      }));
    if (rows.length) {
      const { error } = await db
        .from("content_translations")
        .upsert(rows, { onConflict: "family_id,entity_type,entity_id,field,locale" });
      if (error) throw error;
    }
    return { written: rows.length + canonWritten, skipped: items.length - rows.length };
  } catch (err) {
    console.error("[contentTranslate] paused, source saved anyway", err);
    // 402/403/429 = credits, policy or rate limit: callers stop the whole run.
    const paused = /translate-failed: (402|403|423|429)/.test(String((err as Error)?.message ?? err));
    const reason = /translate-failed: 423/.test(String((err as Error)?.message ?? err)) ? "ai-paused" : paused ? "limit" : "error";
    return { written: 0, skipped: items.length, paused, reason };
  }
}

/**
 * Background sweep: collect the family's translatable texts and translate
 * what is missing or outdated (max `limit` per call). Never throws.
 */
export async function sweepFamilyTranslations(
  db: any,
  familyId: string,
  targetLocale = "en",
  limit = 40,
): Promise<{ written: number; pending: number; paused?: boolean }> {
  try {
    const [concepts, routines, items, wordings, existing, templates] = await Promise.all([
      fetchAllRows((f: number, t: number) => db.from("activity_concepts").select("concept_key, label, activity_prompt, source_locale").eq("family_id", familyId).eq("is_deleted", false).order("id").range(f, t)),
      db.from("saved_routines").select("id, name, source_locale").eq("family_id", familyId).eq("is_deleted", false).limit(500),
      fetchAllRows((f: number, t: number) => db.from("saved_routine_items").select("id, label, source_locale").eq("family_id", familyId).is("deleted_at", null).order("id").range(f, t)),
      fetchAllRows((f: number, t: number) => db.from("talk_phrase_wordings").select("phrase_id, text").eq("family_id", familyId).eq("locale", "de").eq("is_active", true).order("id").range(f, t)),
      fetchAllRows((f: number, t: number) => db.from("content_translations").select("entity_type, entity_id, field, locale, text, source_hash, status, family_id").eq("locale", targetLocale).or(`family_id.is.null,family_id.eq.${familyId}`).order("id").range(f, t)),
      db.from("day_templates").select("id, name").eq("family_id", familyId).eq("is_deleted", false).limit(300),
    ]);
    const all: TranslateItem[] = [
      ...(concepts.data ?? []).map((r: any) => ({ entityType: "activity_concept", entityId: r.concept_key, field: "label", text: r.label ?? "", sourceLocale: r.source_locale ?? "de" })),
      // English image prompt (image models follow English best); display/generation only.
      ...(concepts.data ?? []).map((r: any) => ({ entityType: "activity_concept", entityId: r.concept_key, field: "prompt", text: r.activity_prompt ?? "", sourceLocale: r.source_locale ?? "de" })),
      ...(templates.data ?? []).map((r: any) => ({ entityType: "day_template", entityId: r.id, field: "label", text: r.name ?? "", sourceLocale: "de" })),
      ...(routines.data ?? []).map((r: any) => ({ entityType: "saved_routine", entityId: r.id, field: "label", text: r.name ?? "", sourceLocale: r.source_locale ?? "de" })),
      ...(items.data ?? []).map((r: any) => ({ entityType: "saved_routine_item", entityId: r.id, field: "label", text: r.label ?? "", sourceLocale: r.source_locale ?? "de" })),
      ...(wordings.data ?? []).map((r: any) => ({ entityType: "talk_phrase", entityId: r.phrase_id, field: "label", text: r.text ?? "", sourceLocale: "de" })),
    ].filter((i) => i.text.trim() && i.sourceLocale !== targetLocale) as TranslateItem[];
    const index = buildTranslationIndex((existing.data ?? []) as TranslationRow[]);
    let todo = all.filter((it) => {
      const hit = index.get(translationKey(it.entityType as any, it.entityId, it.field))?.find((t) => t.locale === targetLocale);
      return needsTranslation(hit, it.text);
    });
    if (!todo.length) return { written: 0, pending: 0 };
    // Family-owned texts only run when the family uses the language and its
    // AI is awake; shared activities always go to the system translator.
    const decision = await familyDecision(familyId, targetLocale);
    if (decision.payer === "skip") {
      const canon = await canonicalKeys(todo.filter((i) => i.entityType === "activity_concept").map((i) => i.entityId));
      todo = todo.filter((i) => i.entityType === "activity_concept" && canon.has(i.entityId));
      if (!todo.length) return { written: 0, pending: 0, paused: decision.reason === "ai-paused" };
    }
    const batch = todo.slice(0, limit);
    const res = await translateAndStore(db, familyId, batch, targetLocale);
    return { written: res.written, pending: todo.length - batch.length, paused: res.paused };
  } catch (err) {
    console.error("[contentTranslate] sweep paused", err);
    return { written: 0, pending: 0 };
  }
}

/** Founder overview: per family, how much is translated / outdated / missing. Counts only. */
export type FamilyTranslationStatus = { familyId: string; name: string; total: number; translated: number; stale: number; missing: number; manual: number };

export async function translationStatusOverview(db: any, targetLocale = "en"): Promise<FamilyTranslationStatus[]> {
  const { translationCoverage } = await import("@elija-os/core/i18n/contentLocale");
  const [fams, concepts, existing] = await Promise.all([
    db.from("families").select("id, name").is("deleted_at", null).limit(200),
    fetchAllRows((f: number, t: number) => db.from("activity_concepts").select("family_id, concept_key, label").eq("is_deleted", false).order("id").range(f, t)),
    fetchAllRows((f: number, t: number) => db.from("content_translations").select("entity_type, entity_id, field, locale, text, source_hash, status, family_id").eq("locale", targetLocale).eq("entity_type", "activity_concept").eq("field", "label").order("id").range(f, t)),
  ]);
  const rows = (existing.data ?? []) as TranslationRow[];
  return (fams.data ?? []).map((f: any) => {
    const index = buildTranslationIndex(rows.filter((r) => r.family_id == null || r.family_id === f.id));
    const items = (concepts.data ?? [])
      .filter((c: any) => c.family_id === f.id)
      .map((c: any) => ({
        source: c.label ?? "",
        translation: index.get(translationKey("activity_concept", c.concept_key, "label"))?.find((t) => t.locale === targetLocale),
      }));
    return { familyId: f.id as string, name: (f.name as string) ?? "—", ...translationCoverage(items) };
  });
}
