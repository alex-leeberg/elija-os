/**
 * conceptScope.server.ts — authoritative writes for "Standard activity" vs
 * "Own activity".
 *
 * Two very different powers live here, and they must never blur:
 *   - A FOUNDER writes the global vocabulary (`concept_registry`) directly, and
 *     may push label/prompt/tag edits down into tenant copies that have not
 *     been customised locally.
 *   - A FAMILY ADMIN can only ask. Their request lands in
 *     `concept_registry_requests` and waits for founder review.
 *
 * Retiring a standard concept never deletes anything from a family: existing
 * copies stay usable, they just stop being shareable (theme packs and store
 * previews project canonical, non-retired keys only).
 */

import {
  availableConceptScopeActions,
  planPropagation,
  propagatableFields,
  resolveConceptScopeStatus,
  type ConceptScopeAction,
  type ConceptScopeRole,
  type ConceptScopeStatus,
} from "@elija-os/core/symbols/conceptScope";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { getVerifiedAdminFamily } from "./plannerSync.server";

type Db = any;
const db = () => supabaseAdmin as Db;

export type ConceptScopeInfo = {
  status: ConceptScopeStatus;
  /** Standard energy recommendation, if the vocabulary carries one. */
  standardEnergyImpact: "charge" | "drain" | "neutral" | null;
  standardEnergyDelta: number | null;
  /** True when this tenant is the family that originally proposed the key. */
  isOrigin: boolean;
};

/**
 * Scope info for every concept key a family owns, keyed by concept_key.
 * Read-only, cheap, and folded into the symbols state so both the activity
 * library and the theme matrix render from the same truth.
 */
export async function getConceptScopeMap(
  familyId: string,
  conceptKeys: readonly string[],
): Promise<Record<string, ConceptScopeInfo>> {
  const keys = Array.from(new Set(conceptKeys.filter(Boolean)));
  if (keys.length === 0) return {};

  const [{ data: registry }, { data: requests }] = await Promise.all([
    db()
      .from("concept_registry")
      .select("concept_key, is_canonical, retired_at, origin_family_id, default_energy_impact, default_energy_delta")
      .in("concept_key", keys),
    db()
      .from("concept_registry_requests")
      .select("concept_key, kind, status")
      .eq("family_id", familyId)
      .eq("status", "open")
      .in("concept_key", keys),
  ]);

  const openByKey = new Map<string, "promote" | "retire">();
  for (const row of (requests ?? []) as any[]) {
    openByKey.set(row.concept_key, row.kind === "retire" ? "retire" : "promote");
  }

  const map: Record<string, ConceptScopeInfo> = {};
  const registryByKey = new Map<string, any>(
    ((registry ?? []) as any[]).map((row) => [row.concept_key, row]),
  );

  for (const key of keys) {
    const row = registryByKey.get(key);
    map[key] = {
      status: resolveConceptScopeStatus({
        isCanonical: !!row?.is_canonical,
        retiredAt: row?.retired_at ?? null,
        openRequestKind: openByKey.get(key) ?? null,
      }),
      standardEnergyImpact: normalizeImpact(row?.default_energy_impact),
      standardEnergyDelta:
        typeof row?.default_energy_delta === "number" ? row.default_energy_delta : null,
      isOrigin: row?.origin_family_id === familyId,
    };
  }
  return map;
}

function normalizeImpact(value: unknown): "charge" | "drain" | "neutral" | null {
  return value === "charge" || value === "drain" || value === "neutral" ? value : null;
}

function roleFor(admin: { role?: string; isFounder?: boolean }): ConceptScopeRole {
  if (admin.isFounder) return "founder";
  return admin.role === "admin" ? "family_admin" : "member";
}

export type SetConceptScopeResult = {
  ok: true;
  status: ConceptScopeStatus;
  /** Tenant copies touched by a founder propagation, if any. */
  propagated?: { updated: number; skipped: number };
};

/**
 * Apply a scope action. The action is re-derived server-side from the current
 * status and the caller's tier, so a stale or forged client button cannot
 * escalate privileges.
 */
export async function setConceptScope(
  accessToken: string,
  input: { conceptId: string; action: ConceptScopeAction; rationale?: string },
): Promise<SetConceptScopeResult> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const role = roleFor(admin as any);

  const { data: concept } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label, tags, activity_prompt, energy_impact, energy_delta, child_choice_mode")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept) throw new Error("concept-not-found");

  const scopes = await getConceptScopeMap(admin.familyId, [concept.concept_key]);
  const current = scopes[concept.concept_key]!;
  if (
    !availableConceptScopeActions(current.status, role, { isOrigin: current.isOrigin }).includes(
      input.action,
    )
  ) {
    throw new Error("concept-scope-action-not-allowed");
  }

  const nowIso = new Date().toISOString();

  if (input.action === "make_standard" || input.action === "make_private") {
    const makeStandard = input.action === "make_private" ? false : true;
    // Ownership of a vocabulary key is stamped once, by whoever introduced it.
    const { data: existing } = await db()
      .from("concept_registry")
      .select("concept_key, origin_family_id, label_en, label_de")
      .eq("concept_key", concept.concept_key)
      .maybeSingle();
    const { error } = await db()
      .from("concept_registry")
      .upsert(
        {
          concept_key: concept.concept_key,
          label_de: concept.label,
          // Never copy the German wording into the English field: keep a real
          // translation, otherwise the system translator fills it below.
          label_en:
            existing?.label_en && existing.label_en !== existing.label_de ? existing.label_en : concept.label,
          tags: Array.isArray(concept.tags) ? concept.tags : [],
          is_canonical: makeStandard,
          retired_at: makeStandard ? null : nowIso,
          origin_family_id: existing ? (existing.origin_family_id ?? null) : admin.familyId,
          default_energy_impact: normalizeImpact(concept.energy_impact),
          default_energy_delta:
            typeof concept.energy_delta === "number" ? concept.energy_delta : null,
          default_child_choice_mode: concept.child_choice_mode ?? "flexible",
        },
        { onConflict: "concept_key" },
      );
    if (error) throw new Error("concept-registry-write-failed");
    if (makeStandard) {
      const { translateCanonConcepts } = await import("@/server/contentTranslate.server");
      await translateCanonConcepts("en", { keys: [concept.concept_key] });
    }

    // A founder decision settles any open tenant request for that key.
    await db()
      .from("concept_registry_requests")
      .update({ status: makeStandard ? "approved" : "rejected", resolved_at: nowIso, resolved_by: admin.userId })
      .eq("concept_key", concept.concept_key)
      .eq("status", "open");
  } else if (input.action === "propose_standard" || input.action === "request_retire") {
    // Asking twice is not an error: an existing open request for this family
    // and key simply stands. Other families may hold their own open request.
    const { data: existingRequest } = await db()
      .from("concept_registry_requests")
      .select("id")
      .eq("family_id", admin.familyId)
      .eq("concept_key", concept.concept_key)
      .eq("status", "open")
      .maybeSingle();
    if (!existingRequest) {
      const { error } = await db()
        .from("concept_registry_requests")
        .insert({
          family_id: admin.familyId,
          concept_key: concept.concept_key,
          label_de: concept.label,
          label_en: concept.label,
          kind: input.action === "request_retire" ? "retire" : "promote",
          rationale: input.rationale?.slice(0, 500) ?? null,
          status: "open",
        });
      if (error) {
        console.error("[setConceptScope] proposal-insert-failed", {
          message: error.message,
          conceptKey: concept.concept_key,
        });
        throw new Error("concept-proposal-failed");
      }
    }
  } else {
    const { error } = await db()
      .from("concept_registry_requests")
      .update({ status: "withdrawn", resolved_at: nowIso, resolved_by: admin.userId })
      .eq("family_id", admin.familyId)
      .eq("concept_key", concept.concept_key)
      .eq("status", "open");
    if (error) throw new Error("concept-proposal-withdraw-failed");
  }

  await db().from("audit_events").insert({
    family_id: admin.familyId,
    actor_user_id: admin.userId,
    action: `concept_scope_${input.action}`,
    entity_table: "activity_concepts",
    entity_id: concept.id,
    before: { status: current.status },
    after: { action: input.action },
    metadata: { concept_key: concept.concept_key, role },
  });

  // Steps travel with their activity: promoting or retiring an activity moves
  // its micro-steps in the same breath.
  await syncMicroStepScope({ familyId: admin.familyId, parentConceptId: concept.id });

  const refreshed = await getConceptScopeMap(admin.familyId, [concept.concept_key]);
  return { ok: true, status: refreshed[concept.concept_key]!.status };
}

/**
 * Founder edit of a STANDARD concept: update the vocabulary row, then push the
 * same label/prompt/tags into every tenant copy that has not customised those
 * fields itself (`activity_concepts.field_overrides`, maintained by trigger).
 * Energy is deliberately excluded — a family's physiology is its own.
 */
export async function propagateCanonicalConceptEdit(
  accessToken: string,
  conceptId: string,
): Promise<{ ok: true; updated: number; skipped: number } | { ok: false; reason: string }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!(admin as any).isFounder) return { ok: false, reason: "founder-required" };

  const { data: concept } = await db()
    .from("activity_concepts")
    .select("id, concept_key, label, tags, activity_prompt, autolog_kind, child_choice_mode, start_feel, after_battery, afterglow_override")
    .eq("id", conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept) return { ok: false, reason: "concept-not-found" };

  const scopes = await getConceptScopeMap(admin.familyId, [concept.concept_key]);
  if (scopes[concept.concept_key]?.status !== "standard") {
    return { ok: false, reason: "not-standard" };
  }

  // Keep the vocabulary labels in step with the founder's wording.
  await db()
    .from("concept_registry")
    .update({
      label_de: concept.label,
      tags: Array.isArray(concept.tags) ? concept.tags : [],
      // The question an activity asks is curated vocabulary, not physiology:
      // "shopping for food" must not ask what was eaten in ANY family that
      // never decided for itself. `none` is the explicit "asks nothing".
      default_autolog_kind: (concept as any).autolog_kind ?? null,
      default_child_choice_mode: (concept as any).child_choice_mode ?? "flexible",
    })
    .eq("concept_key", concept.concept_key);
  {
    // Shared wording changed → system translation (never the family's AI budget).
    const { translateCanonConcepts } = await import("@/server/contentTranslate.server");
    await translateCanonConcepts("en", { keys: [concept.concept_key] });
  }

  const { data: copies } = await db()
    .from("activity_concepts")
    .select("id, family_id, field_overrides, energy_model_v2_needs_review")
    .eq("concept_key", concept.concept_key)
    .eq("is_deleted", false)
    .neq("family_id", admin.familyId)
    .limit(2000);

  const rows = ((copies ?? []) as any[]).map((row) => ({
    id: row.id as string,
    fieldOverrides: (row.field_overrides ?? null) as Record<string, unknown> | null,
    energyUnconfirmed: row.energy_model_v2_needs_review === true,
  }));
  // Two-axis energy answers travel only to copies whose family has not
  // confirmed its own answers yet — a confirmed family's physiology wins.
  const c = concept as any;
  if (c.start_feel && c.after_battery) {
    for (const row of rows) {
      if (!row.energyUnconfirmed) continue;
      await db()
        .from("activity_concepts")
        .update({
          start_feel: c.start_feel,
          after_battery: c.after_battery,
          afterglow_override: c.afterglow_override ?? null,
          two_axis_review_reason: "founder",
          field_overrides: row.fieldOverrides ?? {},
        })
        .eq("id", row.id);
    }
  }
  const { targets, outcome } = planPropagation(rows);

  for (const index of targets) {
    const row = rows[index]!;
    const fields = propagatableFields(row.fieldOverrides);
    const patch: Record<string, unknown> = {};
    if (fields.includes("label")) patch["label"] = concept.label;
    if (fields.includes("activity_prompt")) patch["activity_prompt"] = concept.activity_prompt;
    if (fields.includes("tags")) patch["tags"] = Array.isArray(concept.tags) ? concept.tags : [];
    if (fields.includes("child_choice_mode")) patch["child_choice_mode"] = concept.child_choice_mode ?? "flexible";
    if (Object.keys(patch).length === 0) continue;
    // Write `field_overrides` back unchanged: the trigger steps aside whenever
    // the column is set explicitly, so a canonical push is never mistaken for a
    // tenant edit. Without this, the first propagation would lock every copy.
    patch["field_overrides"] = row.fieldOverrides ?? {};
    await db().from("activity_concepts").update(patch).eq("id", row.id);
  }

  await db().from("audit_events").insert({
    family_id: admin.familyId,
    actor_user_id: admin.userId,
    action: "concept_standard_propagated",
    entity_table: "activity_concepts",
    entity_id: concept.id,
    before: null,
    after: outcome,
    metadata: { concept_key: concept.concept_key },
  });

  return { ok: true, ...outcome };
}

/* ------------------------------------------------------------------ *
 * Micro-steps inherit their parent's scope
 * ------------------------------------------------------------------ */

/**
 * A micro-step is not an activity of its own — it is a part of one. So its
 * standard/private status is never decided separately: a step of a STANDARD
 * activity is standard (and therefore travels to the demo, the template and
 * every paying family), a step of a PRIVATE activity stays private.
 *
 * Never throws: a vocabulary hiccup must not undo the step the parent just
 * saved. Call it after creating, duplicating or re-scoping steps.
 */
export async function syncMicroStepScope(input: {
  familyId: string;
  parentConceptId: string;
}): Promise<{ promoted: number; retired: number }> {
  const result = { promoted: 0, retired: 0 };
  try {
    const { data: parent } = await db()
      .from("activity_concepts")
      .select("concept_key")
      .eq("id", input.parentConceptId)
      .eq("family_id", input.familyId)
      .eq("is_deleted", false)
      .maybeSingle();
    if (!parent?.concept_key) return result;

    const parentScope = (await getConceptScopeMap(input.familyId, [parent.concept_key]))[
      parent.concept_key
    ];
    const parentIsStandard =
      parentScope?.status === "standard" || parentScope?.status === "pending_retire";

    const { data: steps } = await db()
      .from("activity_concepts")
      .select("concept_key, label, tags, energy_impact, energy_delta, child_choice_mode")
      .eq("family_id", input.familyId)
      .eq("parent_concept_id", input.parentConceptId)
      .eq("is_deleted", false);
    const stepRows = (steps ?? []) as any[];
    if (stepRows.length === 0) return result;

    const nowIso = new Date().toISOString();
    for (const step of stepRows) {
      if (parentIsStandard) {
        const { data: existing } = await db()
          .from("concept_registry")
          .select("concept_key, origin_family_id")
          .eq("concept_key", step.concept_key)
          .maybeSingle();
        const { error } = await db()
          .from("concept_registry")
          .upsert(
            {
              concept_key: step.concept_key,
              label_de: step.label,
              label_en: step.label,
              tags: Array.isArray(step.tags) ? step.tags : [],
              is_canonical: true,
              retired_at: null,
              origin_family_id: existing ? (existing.origin_family_id ?? null) : input.familyId,
              default_energy_impact: normalizeImpact(step.energy_impact),
              default_energy_delta:
                typeof step.energy_delta === "number" ? step.energy_delta : null,
              default_child_choice_mode: step.child_choice_mode ?? "flexible",
            },
            { onConflict: "concept_key" },
          );
        if (!error) result.promoted += 1;
      } else {
        // Parent went private: the step's key stops being shareable. Existing
        // family copies keep working, exactly like a retired activity.
        const { data: existing } = await db()
          .from("concept_registry")
          .select("concept_key")
          .eq("concept_key", step.concept_key)
          .eq("is_canonical", true)
          .maybeSingle();
        if (!existing) continue;
        const { error } = await db()
          .from("concept_registry")
          .update({ is_canonical: false, retired_at: nowIso })
          .eq("concept_key", step.concept_key);
        if (!error) result.retired += 1;
      }
    }
  } catch (err) {
    console.error("[syncMicroStepScope] failed", {
      parentConceptId: input.parentConceptId,
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return result;
}
