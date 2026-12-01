/**
 * Batch picture generation that keeps running with the page closed.
 *
 * A job row lists the concepts to draw. Each worker request (fired by the
 * database via `wake_symbol_batch`) claims ONE concept under a lease,
 * generates it through the same single-picture path (same price, same
 * charge-after-success), stores the result and wakes the next step. No
 * polling sweeper: the chain stops by itself when the job drains, is
 * cancelled or pauses (empty wallet / gateway trouble).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getVerifiedAdminFamily } from "@/server/plannerSync.server";
import { assertFishAmount } from "@/server/aiBudget.server";
import { resolveImageModel } from "@elija-os/core/symbols/imageModels";
import { clampBatchSize } from "@elija-os/core/symbols/batchPlan";
import { talkBatchPayload, type TalkBatchPayload } from "@elija-os/core/talk/talkStudio";
import { generateTalkSymbolForAdmin } from "./talkSymbols.server";
import {
  generateSymbolForAdmin,
  getAdminSymbolsState,
  signSymbolPath,
  type VerifiedSymbolAdmin,
} from "./adminSymbols.server";

const LEASE_SECONDS = 180;
/** Errors that would hit every next picture too — pause instead of burning through the list. */
const PAUSE_ERRORS = new Set([
  "ai-generation-rate-limited",
  "ai-generation-credits-required",
  "ai-generation-unavailable",
  "ai-generation-not-configured",
]);

export type SymbolBatchView = {
  id: string;
  status: "running" | "done" | "cancelled" | "paused";
  error: string | null;
  modelKey: string;
  priceFish: number;
  total: number;
  done: number;
  failed: number;
  currentLabel: string | null;
  createdAt: string;
  previews: Array<{ conceptId: string; label: string; url: string | null }>;
};

const db = () => supabaseAdmin as any;

async function wake(jobId: string) {
  const { error } = await db().rpc("wake_symbol_batch", { p_job_id: jobId });
  if (error) console.error("[symbolBatch] wake-failed", { jobId, message: error.message });
}

async function toView(job: any): Promise<SymbolBatchView> {
  const talk = talkBatchPayload(job.talk_payload);
  if (talk) {
    let query = db().from("talk_symbol_assets").select("storage_path").eq("symbol_key", talk.slotKey).eq("symbol_set_id", job.set_id).eq("is_deleted", false);
    query = talk.scope === "global" ? query.is("family_id", null) : query.eq("family_id", job.family_id);
    const { data: assets } = await query.order("created_at", { ascending: false }).limit(1);
    const done = (job.done_ids ?? []).length;
    return { id: job.id, status: job.status, error: job.error ?? null, modelKey: job.model_key,
      priceFish: job.price_fish, total: 1, done, failed: (job.failed ?? []).length,
      currentLabel: job.status === "running" ? talk.description : null,
      createdAt: job.created_at,
      previews: done ? [{ conceptId: job.concept_ids[0], label: talk.description, url: await signSymbolPath(assets?.[0]?.storage_path ?? null) }] : [],
    };
  }
  const doneIds: string[] = job.done_ids ?? [];
  const ids = [...doneIds, ...(job.current_concept_id ? [job.current_concept_id] : [])];
  const { data: concepts } = ids.length
    ? await db().from("activity_concepts").select("id, label").in("id", ids)
    : { data: [] };
  const labelOf = new Map<string, string>(((concepts ?? []) as any[]).map((c) => [c.id, c.label]));
  const { data: assets } = doneIds.length
    ? await db()
        .from("symbol_assets")
        .select("activity_concept_id, storage_path, created_at")
        .eq("family_id", job.family_id)
        .eq("symbol_set_id", job.set_id)
        .in("activity_concept_id", doneIds)
        .eq("is_deleted", false)
        .gte("created_at", job.created_at)
        .order("created_at", { ascending: false })
    : { data: [] };
  const pathOf = new Map<string, string>();
  for (const a of (assets ?? []) as any[]) {
    if (!pathOf.has(a.activity_concept_id)) pathOf.set(a.activity_concept_id, a.storage_path);
  }
  // Newest first, at most 12 previews keep the status call light.
  const recent = [...doneIds].reverse().slice(0, 12);
  const previews = await Promise.all(
    recent.map(async (conceptId) => ({
      conceptId,
      label: labelOf.get(conceptId) ?? "",
      url: await signSymbolPath(pathOf.get(conceptId) ?? null),
    })),
  );
  return {
    id: job.id,
    status: job.status,
    error: job.error ?? null,
    modelKey: job.model_key,
    priceFish: job.price_fish,
    total: (job.concept_ids ?? []).length,
    done: doneIds.length,
    failed: (job.failed ?? []).length,
    currentLabel: job.status === "running" && job.current_concept_id ? labelOf.get(job.current_concept_id) ?? null : null,
    createdAt: job.created_at,
    previews,
  };
}

async function latestJob(familyId: string, setId: string) {
  const { data } = await db()
    .from("symbol_batch_jobs")
    .select("*")
    .eq("family_id", familyId)
    .eq("set_id", setId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

export async function startSymbolBatch(
  accessToken: string,
  input: { setId: string; modelKey: string | null; count: number },
): Promise<SymbolBatchView> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await latestJob(admin.familyId, input.setId);
  if (existing?.status === "running") return toView(existing);

  const model = resolveImageModel(input.modelKey);
  const state: any = await getAdminSymbolsState(accessToken, input.setId);
  const missing: string[] = ((state?.matrixAssets ?? []) as any[])
    .filter((m) => !m.asset && m.activityPrompt)
    .map((m) => m.conceptId);
  const count = clampBatchSize(input.count, missing.length);
  if (count === 0) throw new Error("symbol-batch-nothing-missing");
  // At least the first picture must be affordable; each step re-checks.
  await assertFishAmount(admin.familyId, model.priceFish);

  const { data: job, error } = await db()
    .from("symbol_batch_jobs")
    .insert({
      family_id: admin.familyId,
      set_id: input.setId,
      created_by: admin.userId,
      admin_snapshot: admin,
      model_key: model.key,
      price_fish: model.priceFish,
      concept_ids: missing.slice(0, count),
      status: "running",
    })
    .select("*")
    .single();
  if (error || !job) throw new Error("symbol-batch-create-failed");
  await wake(job.id);
  return toView(job);
}

export async function getSymbolBatchStatus(
  accessToken: string,
  input: { setId: string },
): Promise<SymbolBatchView | null> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const job = await latestJob(admin.familyId, input.setId);
  if (!job) return null;
  // Self-heal: a dropped wake leaves the lease expired — restart the chain.
  if (job.status === "running") {
    const leaseOver = !job.lease_until || new Date(job.lease_until).getTime() < Date.now();
    const quietFor = Date.now() - new Date(job.updated_at).getTime();
    if (leaseOver && quietFor > 20_000) await wake(job.id);
  }
  return toView(job);
}

export async function cancelSymbolBatch(accessToken: string, input: { setId: string }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const job = await latestJob(admin.familyId, input.setId);
  if (job && (job.status === "running" || job.status === "paused")) {
    await db()
      .from("symbol_batch_jobs")
      .update({ status: "cancelled", updated_at: new Date().toISOString() })
      .eq("id", job.id);
  }
  return getSymbolBatchStatus(accessToken, input);
}

export async function resumeSymbolBatch(accessToken: string, input: { setId: string }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const job = await latestJob(admin.familyId, input.setId);
  if (job?.status === "paused") {
    await assertFishAmount(admin.familyId, job.price_fish);
    await db()
      .from("symbol_batch_jobs")
      .update({ status: "running", error: null, lease_until: null, updated_at: new Date().toISOString() })
      .eq("id", job.id);
    await wake(job.id);
  }
  return getSymbolBatchStatus(accessToken, input);
}

/**
 * In-session driver: while a parent watches, their open page also pushes the
 * chain one step (same lease, so it never doubles with the server wake).
 */
export async function driveSymbolBatch(accessToken: string, input: { setId: string }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const job = await latestJob(admin.familyId, input.setId);
  if (job?.status === "running") {
    const leaseFree = !job.lease_until || new Date(job.lease_until).getTime() < Date.now();
    if (leaseFree) await runSymbolBatchStep(job.id);
  }
  return getSymbolBatchStatus(accessToken, input);
}

/** Worker: one picture per call. Called by the wake request or the in-session driver. */
export async function runSymbolBatchStep(jobId: string): Promise<{ handled: boolean }> {
  const { data: conceptId, error: claimError } = await db().rpc("claim_studio_symbol_batch_step", {
    p_job_id: jobId,
    p_lease_seconds: LEASE_SECONDS,
  });
  if (claimError) {
    console.error("[symbolBatch] claim-failed", { jobId, message: claimError.message });
    return { handled: false };
  }
  if (!conceptId) return { handled: false };

  const { data: job } = await db().from("symbol_batch_jobs").select("*").eq("id", jobId).single();
  const admin = job.admin_snapshot as VerifiedSymbolAdmin;
  const talk = talkBatchPayload(job.talk_payload);
  let pauseReason: string | null = null;
  let failure: string | null = null;
  try {
    if (job.talk_payload && !talk) throw new Error("talk-batch-payload-invalid");
    if (talk) {
      // An expired lease after a completed upload must not charge/draw twice.
      let prior = db().from("talk_symbol_assets").select("id").eq("symbol_key", talk.slotKey).eq("symbol_set_id", job.set_id).eq("is_deleted", false).gte("created_at", job.created_at);
      prior = talk.scope === "global" ? prior.is("family_id", null) : prior.eq("family_id", job.family_id);
      const { data: completed } = await prior.limit(1);
      if (!completed?.length) await generateTalkSymbolForAdmin(admin, { ...talk, symbolSetId: job.set_id, modelKey: job.model_key });
    } else await generateSymbolForAdmin(admin, job.set_id, conceptId, { modelKey: job.model_key });
  } catch (err) {
    if (err instanceof Response) {
      pauseReason = err.status === 402 ? "fish-empty" : `http-${err.status}`;
    } else {
      const message = err instanceof Error ? err.message : String(err);
      if (PAUSE_ERRORS.has(message) || (talk && /credits-required|rate-limited|unavailable|not-configured|fish|http-403|refused/.test(message))) pauseReason = message;
      else failure = message;
    }
  }

  // Re-read so a cancel during generation wins.
  const { data: fresh } = await db().from("symbol_batch_jobs").select("*").eq("id", jobId).single();
  const patch: Record<string, unknown> = {
    lease_until: null,
    current_concept_id: null,
    updated_at: new Date().toISOString(),
  };
  if (!pauseReason && !failure) patch.done_ids = [...(fresh.done_ids ?? []), conceptId];
  if (talk && !pauseReason && fresh.status === "running") patch.status = "done";
  if (failure) patch.failed = [...(fresh.failed ?? []), { conceptId, error: failure }];
  if (pauseReason && fresh.status === "running") {
    patch.status = "paused";
    patch.error = pauseReason;
  }
  await db().from("symbol_batch_jobs").update(patch).eq("id", jobId);
  if (!pauseReason && !talk && fresh.status === "running") await wake(jobId);
  return { handled: true };
}

/* ── Multi-theme: one activity × several themes (one 1-picture job per theme) ── */

export type MultiThemeEntry = { setId: string; hasPicture: boolean; pictureUrl: string | null; busy: boolean; job: SymbolBatchView | null };

async function multiThemeEntries(familyId: string, conceptId: string, setIds: string[]): Promise<MultiThemeEntry[]> {
  const { data: assets } = await db()
    .from("symbol_assets")
    .select("symbol_set_id, storage_path, created_at")
    .eq("activity_concept_id", conceptId)
    .eq("is_deleted", false)
    .in("symbol_set_id", setIds)
    .order("created_at", { ascending: false });
  // Newest picture per theme, so every theme shows its own real thumbnail.
  const pathBySet = new Map<string, string | null>();
  for (const a of (assets ?? []) as any[]) {
    if (!pathBySet.has(a.symbol_set_id)) pathBySet.set(a.symbol_set_id, a.storage_path ?? null);
  }
  return Promise.all(
    setIds.map(async (setId) => {
      const latest = await latestJob(familyId, setId);
      const { data: own } = await db()
        .from("symbol_batch_jobs")
        .select("*")
        .eq("family_id", familyId)
        .eq("set_id", setId)
        .contains("concept_ids", [conceptId])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      // Only a one-picture job for this activity belongs to the multi-theme view.
      const mine = own && (own.concept_ids ?? []).length === 1 ? own : null;
      if (mine?.status === "running") {
        const leaseOver = !mine.lease_until || new Date(mine.lease_until).getTime() < Date.now();
        if (leaseOver && Date.now() - new Date(mine.updated_at).getTime() > 20_000) await wake(mine.id);
      }
      return {
        setId,
        hasPicture: pathBySet.has(setId),
        pictureUrl: await signSymbolPath(pathBySet.get(setId) ?? null),
        busy: latest?.status === "running" && latest.id !== mine?.id,
        job: mine ? await toView(mine) : null,
      };
    }),
  );
}

export async function getMultiThemeStatus(accessToken: string, input: { conceptId: string; setIds: string[] }) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return multiThemeEntries(admin.familyId, input.conceptId, input.setIds);
}

export async function startMultiThemeBatch(
  accessToken: string,
  input: { conceptId: string; setIds: string[]; modelKey: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const model = resolveImageModel(input.modelKey);
  const { data: concept } = await db()
    .from("activity_concepts")
    .select("id, activity_prompt")
    .eq("id", input.conceptId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!concept?.id) throw new Error("concept-not-found");
  if (!String(concept.activity_prompt ?? "").trim()) throw new Error("symbol-batch-nothing-missing");
  const entries = await multiThemeEntries(admin.familyId, input.conceptId, input.setIds);
  const targets = entries.filter((e) => !e.busy && e.job?.status !== "running").map((e) => e.setId);
  if (!targets.length) throw new Error("symbol-batch-nothing-missing");
  // The whole selection must be affordable up front; each picture still charges after success.
  await assertFishAmount(admin.familyId, model.priceFish * targets.length);
  const { data: jobs, error } = await db()
    .from("symbol_batch_jobs")
    .insert(
      targets.map((setId) => ({
        family_id: admin.familyId,
        set_id: setId,
        created_by: admin.userId,
        admin_snapshot: admin,
        model_key: model.key,
        price_fish: model.priceFish,
        concept_ids: [input.conceptId],
        status: "running",
      })),
    )
    .select("id");
  if (error || !jobs) throw new Error("symbol-batch-create-failed");
  await Promise.all((jobs as any[]).map((j) => wake(j.id)));
  return multiThemeEntries(admin.familyId, input.conceptId, input.setIds);
}

/** Talker batches use the exact same worker, lease and model charge as activities. */
export async function getTalkThemeBatchStatus(admin: VerifiedSymbolAdmin, input: TalkBatchPayload & { setIds: string[] }) {
  const { data: jobs, error } = await db().from("symbol_batch_jobs").select("*")
    .eq("family_id", admin.familyId).in("set_id", input.setIds)
    .contains("talk_payload", { slotKey: input.slotKey, scope: input.scope }).order("created_at", { ascending: false });
  if (error) throw new Error("talk-batch-read-failed");
  return Promise.all(input.setIds.map(async (setId) => {
    const job = (jobs ?? []).find((j: any) => j.set_id === setId);
    if (job?.status === "running" && (!job.lease_until || Date.parse(job.lease_until) < Date.now()) && Date.now() - Date.parse(job.updated_at) > 20_000) await wake(job.id);
    return { setId, job: job ? await toView(job) : null };
  }));
}

export async function startTalkThemeBatch(admin: VerifiedSymbolAdmin, input: TalkBatchPayload & { setIds: string[]; modelKey: string }) {
  const { assertSandboxAllowed } = await import("./demoSandbox.server");
  assertSandboxAllowed(admin.familyId, "ai-spend");
  if (input.scope === "global" && !admin.isFounder) throw new Error("talk-standard-founder-required");
  const model = resolveImageModel(input.modelKey);
  const current = await getTalkThemeBatchStatus(admin, input);
  const targets = current.filter((r) => r.job?.status !== "running" && r.job?.status !== "paused");
  if (!targets.length) return current;
  await assertFishAmount(admin.familyId, model.priceFish * targets.length);
  const { data: jobs, error } = await db().from("symbol_batch_jobs").insert(targets.map(({ setId }) => ({
    family_id: admin.familyId, set_id: setId, created_by: admin.userId, admin_snapshot: admin,
    model_key: model.key, price_fish: model.priceFish, concept_ids: [crypto.randomUUID()],
    talk_payload: { slotKey: input.slotKey, scope: input.scope, description: input.description }, status: "running",
  }))).select("id");
  if (error?.code === "23505") return getTalkThemeBatchStatus(admin, input);
  if (error || !jobs) throw new Error("talk-batch-create-failed");
  await Promise.all(jobs.map((job: { id: string }) => wake(job.id)));
  return getTalkThemeBatchStatus(admin, input);
}
