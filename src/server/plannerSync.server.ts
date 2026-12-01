import { fetchAllRows } from "@/server/fetchAllRows";
import { ensureFlatDayRoutines } from "@/server/flatRoutines.server";
import { readRoutineOrigin } from "@elija-os/core/planner/routineOrigin";
import { moveWithRoutine } from "@elija-os/core/planner/moveWithRoutine";
import { positionBeforeItem } from "@elija-os/core/planner/liveInsertTarget";
import { resolveItemDisplay, withOverrideFields, type OverridableField } from "@elija-os/core/planner/itemDisplay";
import { aiGatewayFetch, AI_CHAT_URL } from "@/server/aiGateway.server";
import {
  chooseBootstrapFamily,
  decideBootstrap,
  deriveFamilyName,
} from "@elija-os/core/auth/tenantBootstrap";
import {
  FOUNDER_EMAILS,
  isFounderEmail,
  resolveRoleTier,
  type RoleTier,
} from "@elija-os/core/auth/roleTiers";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash, randomBytes, randomUUID } from "crypto";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ELIJA_BOOTSTRAP_DEVICE_PIN } from "@/lib/auth/devicePin";
import {
  DEFAULT_OFFLINE_SNAPSHOT,
  LEGACY_CONCEPT_GLYPHS,
  SYMBOL_ASSET_CACHE_VERSION,
  type PlannerQueueItem,
  type RoutineTemplate,
} from "@/types/elija";
import {
  daySegmentIndex,
  normalizeDaySegment,
  normalizeTimeAnchor,
  type DaySegment,
} from "@/lib/planner/daySegments";
import {
  collectSuppressionMapByParentConceptKey,
  isChildConceptSuppressed,
  mergeSuppressedChildConceptKey,
} from "@/lib/planner/childSuppression";
import { addDaysIso, getElijaTodayIso } from "@/lib/planner/today";
import { resolveFamilyLiveDayKey } from "./dayRollover.server";
/*
 * The public demo is no longer a projection: the sandbox holds REAL
 * `planned_days` / `planned_day_items` rows, re-materialised from the curated
 * Demo Master on every reset. Every read path below is therefore the same
 * code a paying family runs — one system, no shadow branch.
 */

/** Inclusive ISO date walk, capped so a bad range can never spin. */
function isoDatesBetween(fromDate: string, toDate: string, maxDays = 120): string[] {
  const dates: string[] = [];
  let cursor = fromDate;
  for (let i = 0; i < maxDays && cursor <= toDate; i += 1) {
    dates.push(cursor);
    cursor = addDaysIso(cursor, 1);
  }
  return dates;
}
import {
  buildCapacityBudgetBlock,
  validateAiPlanCapacity,
} from "@/lib/planner/aiCapacityValidator";
import { type AiCronName, buildOriginTag } from "@/lib/planner/aiOriginIdempotency";
import { getDayCapacityMap, type DayCapacityMap } from "@/lib/planner/waterfall";
import type {
  DeviceCompletionInput,
  DeviceCompletionResult,
  CloudActiveSymbol,
  DeviceSessionResult,
  PlannerCloudSnapshot,
} from "@/lib/sync/cloudTypes";

import { berlinMinutesOfDay, elijaDayKey, hhmmToMinutes } from "@/lib/time/berlinNow";
import {
  classifyRoutineInstance,
  planRoutineChildReplace,
  type RoutineInstanceScope,
} from "@elija-os/core/planner/routinePropagation";

import { getAuditSummary } from "./audit.server";
import { composeSystemPrompt } from "./aiCore.server";
import { buildChildProfileBlock, getActiveChildProfile } from "./childProfile.server";
import { resolveDayTemplate, type DayTemplate } from "./dayTemplates.server";
import { familyMayUseSharedGoogle } from "@/server/tenantOwner.server";
import { assertSandboxAllowed } from "@/server/demoSandbox.server";
import { DEMO_SANDBOX_FAMILY_ID, isSandboxBlocked } from "@/lib/demo/sandboxPolicy";
import { resolveActiveMembership } from "@/lib/tenant/activeFamily";
import { normalizeOpenQueue } from "@/lib/sync/filterOpenKidQueue";
import { resolveFamilySymbolAssets } from "@/server/symbolResolution.server";
import { cleanChildChoiceMode } from "@elija-os/core/kid/childChoiceMode";

// Slice C — Store A (`planner_items`) is fully decommissioned. All admin /
// AI / device mutation paths write only to `planned_day_items` (Store B).
// The legacy `mirrorPlannedDayToLive` B→A bridge has been removed; the
// remaining read-only crons (executive-scaffold, social-graph-memory,
// counterfactual-review, lifeTimeline, devPreview) now read Store B directly.

type DeviceActiveSymbol = CloudActiveSymbol & { signedUrl?: string | null };

type AiDraftInput = {
  manualContext: string;
  transitionGranularity: "low" | "medium" | "high";
  scheduledFor?: string;
  /** Optional: existing queue items to inform a re-draft (diff context). */
  currentQueue?: Array<{ label: string; daySegment?: string; startTime?: string; status?: string }>;
  /** Optional: caller marker (e.g. "cron:rolling-horizon"). */
  source?: "manual" | "ai" | "cron";
  /**
   * When true, locked + completed planned_day_items for the target date are
   * preserved verbatim and passed to the AI as fixed anchors.
   */
  preserveCompleted?: boolean;
  /**
   * v4 — name of the cron that triggered this draft (e.g. "rolling-horizon").
   * When set, persisted AI rows get a stable `metadata.origin` tag so the
   * cron's next tick can idempotently delete its own un-started leftovers
   * before re-inserting. See `aiOriginIdempotency.ts`.
   */
  originCron?: AiCronName;
};

type PlannerConceptContext = {
  id: string;
  concept_key: string;
  label: string;
  tags: string[] | null;
  default_min_duration_seconds: number | null;
  /** Phase 5.1 — Monotropism fields (replace prose with enums). */
  location_id: string | null;
  energy_impact: "charge" | "drain" | "neutral" | null;
  hyperfocus_risk: boolean | null;
  requires_transition_support: boolean | null;
  cognitive_load_int: 1 | 2 | 3 | null;
};

type PlannerLocationContext = {
  id: string;
  label: string;
  zone: "ground_floor" | "upstairs" | "basement" | "outside" | "vehicle" | "external" | "other";
  short_code: number;
};

type AiDraftToolItem = {
  activity_concept_id: string;
  activityConceptId?: string;
  source?: "template" | "ai";
  day_segment: DaySegment;
  daySegment?: DaySegment;
  start_time?: string;
  startTime?: string;
  end_time?: string;
  endTime?: string;
  min_duration_seconds?: number;
  minDurationSeconds?: number;
  rationale?: string;
  location_id?: string;
  locationId?: string;
  cognitive_load?: 1 | 2 | 3;
  cognitiveLoad?: 1 | 2 | 3;
};

// Phase 3 — Sliding TTL. The kid iPad is a kiosk device that may go days
// without a parent in front of it. A 24h hard TTL silently expires the
// session and the device renders yesterday's snapshot forever ("29h stale"
// bug). We now issue a 30-day token and slide the expiry forward on every
// successful snapshot read (see findDeviceSession).
export const DEFAULT_DEVICE_TOKEN_TTL_HOURS = 24 * 30;
export const SLIDE_DEVICE_TOKEN_TTL_MS = DEFAULT_DEVICE_TOKEN_TTL_HOURS * 60 * 60 * 1000;

/**
 * Pure helper — computes the next sliding expiry timestamp for a device
 * session given `now` (ms since epoch). Extracted so we can Vitest-verify
 * the sliding-TTL contract without standing up a full Postgres mock.
 */
export function computeSlidingDeviceTokenExpiry(now: number): {
  expiresAt: string;
  expiresAtMs: number;
} {
  const expiresAtMs = now + SLIDE_DEVICE_TOKEN_TTL_MS;
  return { expiresAt: new Date(expiresAtMs).toISOString(), expiresAtMs };
}

const DEFAULT_DEVICE_NAME = "Elija iPad";
const AI_PLANNER_MODEL = "google/gemini-3-flash-preview";
/**
 * Single source of truth for the founder identity lives in
 * `@elija-os/core/auth/roleTiers` (`FOUNDER_EMAILS`). This alias is kept for
 * invite bookkeeping call sites only — never edit it directly.
 */
export const ROOT_ADMIN_EMAIL = FOUNDER_EMAILS[0];

type AdminRole = "admin" | "caregiver";

export function normalizeAdminEmail(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase();
}

type AdminAuthUser = { email?: string | null; user_metadata?: Record<string, unknown> | null };

function getAuthDisplayName(user: AdminAuthUser) {
  const metadata = user.user_metadata ?? {};
  return (
    String(metadata.full_name ?? metadata.name ?? "").trim() ||
    normalizeAdminEmail(user.email) ||
    "Parent"
  );
}

function getAuthAvatarUrl(user: AdminAuthUser) {
  const metadata = user.user_metadata ?? {};
  return String(metadata.avatar_url ?? metadata.picture ?? "").trim() || null;
}

async function ensureAcceptedFamilyInvite(
  familyId: string,
  userId: string,
  email: string,
  role: AdminRole,
) {
  const inviteClient = supabaseAdmin as any;
  const { data: existing } = await inviteClient
    .from("family_invites")
    .select("id")
    .eq("family_id", familyId)
    .ilike("email", email)
    .limit(1)
    .maybeSingle();
  const payload = {
    email,
    role,
    accepted_by: userId,
    accepted_at: new Date().toISOString(),
    revoked_at: null,
    is_deleted: false,
    updated_by: userId,
  };
  if (existing?.id) {
    await inviteClient
      .from("family_invites")
      .update(payload)
      .eq("id", existing.id)
      .eq("family_id", familyId);
    return;
  }
  await inviteClient.from("family_invites").insert({
    ...payload,
    family_id: familyId,
    invited_by: userId,
    created_by: userId,
  });
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function logPlannerAudit(
  familyId: string,
  userId: string,
  action: string,
  metadata: Record<string, unknown>,
  after?: Record<string, unknown> | null,
) {
  const auditClient = supabaseAdmin as any;
  await auditClient.from("audit_events").insert({
    family_id: familyId,
    actor_user_id: userId,
    action,
    entity_table: "planned_day_items",
    entity_id: null,
    before: null,
    after: after ?? null,
    metadata,
  });
}

function fallbackPinHash(pin: string) {
  return sha256(pin);
}

function stableUuidFromText(value: string) {
  const hex = sha256(value).slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${(
    (parseInt(hex.slice(16, 18), 16) & 0x3f) |
    0x80
  ).toString(16)}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

function toCloudUuid(familyId: string, localId: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(localId)
    ? localId
    : stableUuidFromText(`${familyId}:${localId}`);
}

/**
 * Returns the canonical Postgres UUID for a template. If the caller already has
 * a real cloud UUID (e.g. loaded via `getAdminRoutineTemplates`) we keep it as-is
 * so subsequent saves don't accidentally retire the row by hashing it into a
 * different identifier. For locally-generated ids (e.g. `template-${Date.now()}`)
 * we derive a deterministic UUID scoped per family.
 */
function toStableTemplateId(familyId: string, localOrCloudId: string) {
  return toCloudUuid(familyId, localOrCloudId);
}

function isUuid(value: string | undefined) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value ?? "",
  );
}

function mapCloudStatus(status: string, position: number): PlannerQueueItem["status"] {
  if (status === "completed") return "completed";
  if (status === "active") return "active";
  if (position === 1) return "next";
  return "later";
}

function normalizeCloudQueue(items: PlannerQueueItem[]) {
  return normalizeOpenQueue(items);
}

export async function getVerifiedAdminFamily(accessToken: string) {
  const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(accessToken);
  const user = authData.user;
  const userId = user?.id;
  const email = normalizeAdminEmail(user?.email);
  if (authError || !userId || !email || !user) throw new Error("admin-auth-required");
  const displayName = getAuthDisplayName(user);
  const avatarUrl = getAuthAvatarUrl(user);

  // Multi-tenant: a user (the PO) can hold roles in several families. The
  // profile's `active_family_id` decides which one this request resolves to;
  // it falls back to the first membership when unset or stale.
  const { data: roleRows, error: roleRowsError } = await supabaseAdmin
    .from("user_roles")
    .select("family_id, role")
    .eq("user_id", userId)
    .eq("is_deleted", false)
    .in("role", ["admin", "caregiver"])
    .order("created_at", { ascending: true });

  const { data: profileRow } = await (supabaseAdmin as any)
    .from("profiles")
    .select("active_family_id, family_id")
    .eq("id", userId)
    .maybeSingle();

  // A failed lookup must never look like "no membership": that once bootstrapped
  // empty phantom families for an invited parent and hid her real family.
  if (roleRowsError) throw new Error("membership-lookup-failed");
  const memberships = (roleRows ?? []) as Array<{ family_id: string; role: string }>;
  const activePref = profileRow?.active_family_id ?? null;
  let contentByFamily: Map<string, number> | undefined;
  if (memberships.length > 1 && !memberships.some((m) => m.family_id === activePref)) {
    const ids = [...new Set(memberships.map((m) => m.family_id))];
    const counts = await Promise.all(
      ids.map(async (id) => {
        const { count } = await supabaseAdmin
          .from("planned_day_items")
          .select("id", { count: "exact", head: true })
          .eq("family_id", id);
        return [id, count ?? 0] as const;
      }),
    );
    contentByFamily = new Map(counts);
  }
  const role = resolveActiveMembership(memberships, activePref, contentByFamily);

  async function deriveSuperAdmin(familyId: string) {
    const { data } = await supabaseAdmin
      .from("families")
      .select("created_by")
      .eq("id", familyId)
      .maybeSingle();
    return data?.created_by ? data.created_by === userId : false;
  }

  // System-level tier. Email-based on purpose: owning a tenant (which every
  // self-serve customer does) must NEVER grant developer tooling.
  const isFounder = isFounderEmail(email);

  function tierFor(isFamilyCreator: boolean, familyRole: string): RoleTier {
    return resolveRoleTier({ email, isFamilyCreator, familyRole });
  }

  if (role?.family_id) {
    if (email === ROOT_ADMIN_EMAIL) {
      await ensureAcceptedFamilyInvite(role.family_id, userId, email, "admin");
    } else {
      const inviteClient = supabaseAdmin as any;
      const { data: allowedInvite } = await inviteClient
        .from("family_invites")
        .select("id, role")
        .eq("family_id", role.family_id)
        .ilike("email", email)
        .eq("is_deleted", false)
        .is("revoked_at", null)
        .limit(1)
        .maybeSingle();
      if (!allowedInvite?.id) throw new Error("unauthorized-admin-email");
      const allowedRole = allowedInvite.role === "admin" ? "admin" : "caregiver";
      if (allowedRole !== role.role) {
        await supabaseAdmin
          .from("user_roles")
          .update({ role: allowedRole, updated_by: userId })
          .eq("user_id", userId)
          .eq("family_id", role.family_id)
          .eq("is_deleted", false);
      }
      role.role = allowedRole;
    }
    await supabaseAdmin.from("profiles").upsert(
      {
        id: userId,
        family_id: role.family_id,
        ...(profileRow?.active_family_id ? {} : { active_family_id: role.family_id }),
        display_name: displayName,
        avatar_url: avatarUrl,
        updated_by: userId,
      },
      { onConflict: "id" },
    );
    await ensureDefaultCloudDevice(role.family_id, userId);
    const isSuperAdmin = await deriveSuperAdmin(role.family_id);
    return {
      userId,
      familyId: role.family_id,
      email,
      displayName,
      role: role.role as AdminRole,
      isSuperAdmin,
      isFounder,
      tier: tierFor(isSuperAdmin, role.role),
    };
  }

  const inviteClient = supabaseAdmin as any;
  const { data: invite, error: inviteError } = await inviteClient
    .from("family_invites")
    .select("id, family_id, role")
    .ilike("email", email)
    .eq("is_deleted", false)
    .is("revoked_at", null)
    .order("accepted_at", { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (inviteError) throw new Error("invite-lookup-failed");

  // Single source of truth for the branch (unit-tested in
  // packages/core/src/auth/tenantBootstrap.test.ts).
  // Prior family = profile still points at a living family, or a (now removed)
  // role existed. Such accounts are refused instead of self-served.
  let hasPriorFamily = false;
  if (!invite?.family_id) {
    const { count: pastRoles, error: pastRolesError } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (pastRolesError) throw new Error("membership-lookup-failed");
    hasPriorFamily = (pastRoles ?? 0) > 0 || Boolean(profileRow?.family_id);
  }
  const decision = decideBootstrap({
    hasMembership: false,
    inviteFamilyId: invite?.family_id ?? null,
    inviteRole: invite?.role ?? null,
    hasPriorFamily,
  });
  if (decision.kind === "refuse-known-member") throw new Error("family-membership-missing");

  let familyId =
    decision.kind === "join-invited" ? decision.familyId : (undefined as string | undefined);
  let adminRole: "admin" | "caregiver" =
    decision.kind === "join-invited" ? decision.role : "caregiver";

  if (decision.kind === "self-serve") {
    // Self-serve SaaS: any brand-new verified account provisions its OWN
    // tenant. Previously only ROOT_ADMIN_EMAIL could bootstrap, which made
    // public sign-up impossible (every stranger hit unauthorized-admin-email).
    const isRootAdmin = email === ROOT_ADMIN_EMAIL;

    // Duplicate guard: concurrent bootstrap calls for the same account used to
    // each insert their own `families` row, so one household existed up to 4x
    // and every cron tick instrumented all of them. Reuse the oldest row this
    // account already created instead of inserting a second one.
    const existingOwned = await claimBootstrapFamily(userId);
    if (existingOwned) {
      familyId = existingOwned;
    } else {
      const { data: family, error: familyError } = await supabaseAdmin
        .from("families")
        .insert({
          name: deriveFamilyName({
            email,
            displayName,
            isRootAdmin,
          }),
          created_by: userId,
          updated_by: userId,
        })
        .select("id")
        .single();
      if (familyError || !family) throw new Error("family-bootstrap-failed");
      // Re-read after the insert: if two requests raced, the oldest row wins and
      // the loser is neutralised so no cron work ever targets it.
      familyId = (await claimBootstrapFamily(userId)) ?? family.id;
    }
    adminRole = "admin";

    await inviteClient.from("family_invites").insert({
      family_id: familyId,
      email,
      role: "admin",
      invited_by: userId,
      accepted_by: userId,
      accepted_at: new Date().toISOString(),
      created_by: userId,
      updated_by: userId,
      // Keep audit logs honest: only the root admin row is a root bootstrap.
      metadata: isRootAdmin ? { bootstrap_root_admin: true } : { self_serve_bootstrap: true },
    });
  }

  const verifiedFamilyId = familyId;
  if (!verifiedFamilyId) throw new Error("family-bootstrap-failed");

  const roleClient = supabaseAdmin as any;
  const { error: roleError } = await roleClient.from("user_roles").insert({
    family_id: verifiedFamilyId,
    user_id: userId,
    role: adminRole,
    created_by: userId,
    updated_by: userId,
  });
  if (roleError) throw new Error("family-role-bootstrap-failed");

  await supabaseAdmin.from("profiles").upsert(
    {
      id: userId,
      family_id: verifiedFamilyId,
      display_name: displayName,
      avatar_url: avatarUrl,
      updated_by: userId,
    },
    { onConflict: "id" },
  );
  if (invite?.id) {
    await inviteClient
      .from("family_invites")
      .update({ accepted_by: userId, accepted_at: new Date().toISOString(), updated_by: userId })
      .eq("id", invite.id)
      .eq("family_id", verifiedFamilyId);
  }
  await ensureDefaultCloudDevice(verifiedFamilyId, userId);

  const isSuperAdmin = await deriveSuperAdmin(verifiedFamilyId);
  return {
    userId,
    familyId: verifiedFamilyId,
    email,
    displayName,
    role: adminRole,
    isSuperAdmin,
    isFounder,
    tier: tierFor(isSuperAdmin, adminRole),
  };
}

/**
 * Returns the ONE family this account should own, neutralising any duplicate
 * rows a raced bootstrap left behind (flagged synthetic + goals disabled, never
 * hard-deleted). Returns null when the account owns no family yet.
 */
async function claimBootstrapFamily(userId: string): Promise<string | null> {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("families")
    .select("id, created_at, is_deleted, is_synthetic")
    .eq("created_by", userId)
    .eq("is_deleted", false);
  const choice = chooseBootstrapFamily((data ?? []) as any[]);
  if (!choice.keep) return null;
  if (choice.duplicates.length > 0) {
    const dupIds = choice.duplicates.map((r) => r.id);
    console.warn("[bootstrap] duplicate-family-neutralised", { userId, dupIds });
    await client.from("families").update({ is_synthetic: true }).in("id", dupIds);
    await client.from("agent_goals").update({ enabled: false }).in("family_id", dupIds);
  }
  return choice.keep.id;
}

async function ensureDefaultCloudDevice(familyId: string, userId: string) {
  // Soft-skip: the sandbox visitor must not provision a real paired device.
  if (isSandboxBlocked(familyId, "device-pairing")) return;
  const { data: existing } = await supabaseAdmin
    .from("elija_devices")
    .select("id")
    .eq("family_id", familyId)
    .eq("is_active", true)
    .eq("is_deleted", false)
    .limit(1);
  if (existing?.length) return;

  await supabaseAdmin.from("elija_devices").insert({
    family_id: familyId,
    device_name: DEFAULT_DEVICE_NAME,
    device_type: "ipad",
    pin_hash: fallbackPinHash(ELIJA_BOOTSTRAP_DEVICE_PIN),
    created_by: userId,
    updated_by: userId,
  });
}

/**
 * Serialize a PostgREST/Postgres error into a string that captures *every*
 * diagnostic field. PostgREST sometimes returns errors where `message` is an
 * empty string while `code`, `details`, or `hint` carry the real signal —
 * that's the source of the bare `activity-concept-create-failed:` we kept
 * seeing in the dialog.
 */
function serializePgError(error: unknown): string {
  if (!error) return "no error returned";
  if (typeof error !== "object") return String(error);
  const e = error as { code?: string; message?: string; details?: string; hint?: string };
  const parts: string[] = [];
  if (e.code) parts.push(`code=${e.code}`);
  if (e.message) parts.push(`message=${e.message}`);
  if (e.details) parts.push(`details=${e.details}`);
  if (e.hint) parts.push(`hint=${e.hint}`);
  if (parts.length === 0) {
    // Service-role calls bypass RLS, so the empty-error case here is NOT an
    // RLS denial. The most common cause is a select-after-write that returned
    // zero rows (e.g. `.single()` after an upsert that didn't refresh the
    // soft-deleted row), or a transport-level error PostgREST swallowed.
    return "opaque PostgREST error (no code/message/details/hint) — likely select-after-write returning zero rows or unique-constraint state mismatch";
  }
  return parts.join(" | ");
}

async function ensureActivityConcept(
  familyId: string,
  userId: string,
  item: { conceptId: string; label: string; minDurationSeconds?: number },
) {
  // Pre-validation guard: PostgREST/Postgres can return an empty-message error
  // when a NOT NULL text column is sent as `''` instead of `null`. Catching
  // bad input here makes the failure mode self-explanatory instead of opaque.
  const conceptKey = String(item.conceptId ?? "").trim();
  const label = String(item.label ?? "").trim() || "Aktivität";
  if (!conceptKey) {
    throw new Error(
      "activity-concept-create-failed: empty conceptId (item is missing a concept_key)",
    );
  }
  if (!familyId || !isUuid(familyId)) {
    throw new Error(`activity-concept-create-failed: invalid familyId (${String(familyId)})`);
  }
  if (!userId) {
    throw new Error("activity-concept-create-failed: missing userId");
  }

  // Duplicate guard: a freshly created activity may hand us its row UUID
  // instead of its concept_key (Live-tab "create from search"). Resolve it to
  // the existing row rather than inserting a key-less copy.
  if (isUuid(conceptKey)) {
    const { data: byId } = await supabaseAdmin
      .from("activity_concepts")
      .select("id")
      .eq("family_id", familyId)
      .eq("id", conceptKey)
      .maybeSingle();
    if (byId) return byId.id;
  }

  // Explicit select → update (resurrect soft-deleted) → insert. Replaces the
  // previous `.upsert(...).select().single()` chain whose `.single()` would
  // throw PGRST116 with an empty `message` when the soft-delete row state
  // confused PostgREST's returning clause — that was the source of the
  // opaque "empty error object" the operator kept seeing.
  const { data: existing, error: selectError } = await supabaseAdmin
    .from("activity_concepts")
    .select("id, is_deleted")
    .eq("family_id", familyId)
    .eq("concept_key", conceptKey)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (selectError) {
    console.error("[ensureActivityConcept] select failed", {
      familyId,
      conceptKey,
      error: JSON.stringify(selectError),
    });
    throw new Error(
      `activity-concept-create-failed: select phase: ${serializePgError(selectError)}`,
    );
  }

  if (existing) {
    const { error: updateError } = await supabaseAdmin
      .from("activity_concepts")
      .update({
        label,
        default_min_duration_seconds: item.minDurationSeconds ?? 0,
        is_deleted: false,
        updated_by: userId,
      })
      .eq("id", existing.id);
    if (updateError) {
      console.error("[ensureActivityConcept] update failed", {
        familyId,
        conceptKey,
        existingId: existing.id,
        error: JSON.stringify(updateError),
      });
      throw new Error(
        `activity-concept-create-failed: update phase: ${serializePgError(updateError)}`,
      );
    }
    return existing.id;
  }

  const { data: inserted, error: insertError } = await supabaseAdmin
    .from("activity_concepts")
    .insert({
      family_id: familyId,
      concept_key: conceptKey,
      label,
      default_min_duration_seconds: item.minDurationSeconds ?? 0,
      is_deleted: false,
      created_by: userId,
      updated_by: userId,
    })
    .select("id")
    .single();
  if (insertError || !inserted) {
    console.error("[ensureActivityConcept] insert failed", {
      familyId,
      conceptKey,
      error: insertError ? JSON.stringify(insertError) : "no row returned",
    });
    throw new Error(
      `activity-concept-create-failed: insert phase: ${
        insertError ? serializePgError(insertError) : "insert returned no row"
      }`,
    );
  }
  return inserted.id;
}

async function getAdminPlannerSnapshot(familyId: string) {
  // Honours the parent's display look-ahead ("Morgigen Plan laden") so the
  // live view and the child device never render different days.
  const today = await resolveFamilyLiveDayKey(familyId);
  const client = supabaseAdmin as any;

  // v4 Slice B — read Store B (planned_day_items) directly. The legacy
  // legacy row mapper path was deleted; we share
  // the same row shape + mapper the iPad device snapshot uses below.
  const { data: day } = await client
    .from("planned_days")
    .select("id, flow_revision")
    .eq("family_id", familyId)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();

  if (!day) {
    return {
      liveDayKey: today,
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      plannedDayId: null as string | null,
      flowRevision: 0,
      audit: await getAuditSummary(),
    };
  }

  await ensureFlatDayRoutines(familyId, day.id, today);
  const { data: freshDay } = await client.from("planned_days").select("flow_revision").eq("id", day.id).maybeSingle();
  if (freshDay) day.flow_revision = freshDay.flow_revision;
  const { data } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, parent_item_id, is_routine, saved_routine_id, routine_color, source, is_locked, ai_rationale, completed_at, child_vetoed_at, energy_step_v2, metadata, updated_at",
    )
    .eq("planned_day_id", day.id)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  await attachConceptColors(client, (data ?? []) as PlannedItemRow[]);

  if (!data?.length) {
    return {
      liveDayKey: today,
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      plannedDayId: day.id as string,
      flowRevision: Number(day.flow_revision ?? 0),
      audit: await getAuditSummary(),
    };
  }

  const rows = data as PlannedItemRow[];
  const latest = rows.reduce<PlannedItemRow | null>(
    (current, row) =>
      !current || new Date(row.updated_at).getTime() > new Date(current.updated_at).getTime()
        ? row
        : current,
    null,
  );

  return {
    liveDayKey: today,
    plannedDayId: day.id as string,
    flowRevision: Number(day.flow_revision ?? 0),

    plannerQueueToday: normalizeCloudQueue(
      rows.map((row, index) => mapPlannedItemRowToQueueItem(row, index)),
    ),
    // Store-B rows don't carry `updated_by`; pass null and let the audit
    // helper fall back to the family-level audit context. Timestamp comes
    // from the freshest planned_day_items row.
    audit: await getAuditSummary(null, latest?.updated_at),
  };
}

type TemplateRow = {
  id: string;
  name: string;
  updated_at: string;
  template_items: Array<{
    activity_concept_id: string;
    position: number;
    min_duration_seconds: number | null;
    day_segment?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    metadata: { symbol?: string } | null;
    activity_concepts:
      | { concept_key?: string; label?: string }
      | Array<{ concept_key?: string; label?: string }>
      | null;
  }>;
};

async function getAdminRoutineTemplates(familyId: string) {
  const { data } = await supabaseAdmin
    .from("templates")
    .select(
      "id, name, updated_at, template_items(activity_concept_id, position, min_duration_seconds, day_segment, start_time, end_time, metadata, activity_concepts(concept_key, label))",
    )
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .eq("template_items.is_deleted", false)
    .order("updated_at", { ascending: false });

  if (!data?.length) return DEFAULT_OFFLINE_SNAPSHOT.routineTemplates;

  return (data as TemplateRow[]).map((template) => ({
    id: template.id,
    label: template.name,
    updatedAt: template.updated_at,
    items: [...(template.template_items ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((item) => {
        const concept = Array.isArray(item.activity_concepts)
          ? item.activity_concepts[0]
          : item.activity_concepts;
        const conceptId = concept?.concept_key ?? item.activity_concept_id;
        return {
          conceptId,
          label: concept?.label ?? "Aktivität",
          symbol:
            item.metadata?.symbol ??
            LEGACY_CONCEPT_GLYPHS.find((symbol) => symbol.conceptId === conceptId)?.glyph ??
            "□",
          daySegment: normalizeDaySegment(item.day_segment),
          startTime: normalizeTimeAnchor(item.start_time),
          endTime: normalizeTimeAnchor(item.end_time),
          minDurationSeconds: item.min_duration_seconds || undefined,
        };
      }),
  })) satisfies RoutineTemplate[];
}

export async function getDeviceActiveSymbols(familyId: string): Promise<{
  activeSymbolSet: { id: string | null; name: string | null; updatedAt: string | null };
  activeSymbols: DeviceActiveSymbol[];
}> {
  const db = supabaseAdmin as any;
  // Themes are subscribed, not copied: the artwork may live under the theme
  // owner's family, so resolution goes through the shared resolver.
  const [resolution, { data: concepts }] = await Promise.all([
    resolveFamilySymbolAssets(familyId),
    fetchAllRows((from, to) =>
      db
        .from("activity_concepts")
        .select("id, concept_key, label, updated_at")
        .eq("family_id", familyId)
        .eq("is_deleted", false)
        .order("label", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);
  const activeSet = resolution.activeSetId
    ? {
        id: resolution.activeSetId,
        name: resolution.activeSetName,
        updated_at: resolution.activeSetUpdatedAt,
      }
    : null;

  const assetByConcept = new Map(
    [...resolution.byConceptId.entries()].map(([conceptId, entry]) => [conceptId, entry.row]),
  );
  // HOTFIX (fix/critical-sync-restore): previously this loop awaited
  // `supabase.storage.createSignedUrl(...)` for EVERY concept on EVERY
  // snapshot fetch — N storage round-trips per poll, easily 30+ seconds
  // for families with dozens of concepts, which stacked behind the 10s
  // poll interval and wedged the iPad. The client already prefers
  // `proxyUrl` (same-origin /api/symbol-asset/...) and only falls back to
  // signedUrl for legacy snapshots. We stop generating signed URLs here;
  // the proxy route handles auth + transforms server-side.
  const activeSymbols = (concepts ?? []).map((concept: any) => {
    const fallback = LEGACY_CONCEPT_GLYPHS.find(
      (symbol) => symbol.conceptId === concept.concept_key,
    );
    const asset = assetByConcept.get(concept.id) as any | undefined;
    return {
      id: asset?.id ?? `symbol-${concept.concept_key}`,
      conceptId: concept.concept_key,
      label: concept.label,
      glyph: fallback?.glyph ?? "□",
      storagePath: asset?.storage_path,
      assetUpdatedAt: asset?.updated_at,
      assetCacheVersion: SYMBOL_ASSET_CACHE_VERSION,
      updatedAt: asset?.updated_at ?? concept.updated_at,
      // Same-origin proxy: never expires, safe to persist, no CORS.
      proxyUrl: asset?.storage_path
        ? `/api/symbol-asset/${encodeURI(asset.storage_path)}?w=400`
        : undefined,
      signedUrl: null,
    } satisfies DeviceActiveSymbol;
  });

  return {
    activeSymbolSet: {
      id: activeSet?.id ?? null,
      name: activeSet?.name ?? null,
      updatedAt: activeSet?.updated_at ?? null,
    },
    activeSymbols,
  };
}

/**
 * Phase 5.1 — emit one ultra-compact JSON object per concept. Default values
 * (false flags, null/missing fields) are omitted to minimise tokens. Short
 * keys map to: loc=location.short_code, load=cognitive_load_int (1-3),
 * nrg=energy_impact, foc=hyperfocus_risk, sup=requires_transition_support,
 * dur=default_min_duration_seconds, tag=top tags.
 *
 * `behavior_notes` is INTENTIONALLY excluded — it lives in the DB as a
 * parent-only memo and must not be sent to the LLM.
 */
function summarizeConceptForLLM(
  concept: PlannerConceptContext,
  locationShortCodeById: Map<string, number>,
) {
  const out: Record<string, unknown> = {
    id: concept.id,
    k: concept.concept_key,
    n: concept.label,
  };
  const shortCode = concept.location_id
    ? locationShortCodeById.get(concept.location_id)
    : undefined;
  if (typeof shortCode === "number") out.loc = shortCode;
  if (concept.cognitive_load_int) out.load = concept.cognitive_load_int;
  if (concept.energy_impact) out.nrg = concept.energy_impact;
  if (concept.hyperfocus_risk) out.foc = true;
  if (concept.requires_transition_support) out.sup = true;
  if (concept.default_min_duration_seconds && concept.default_min_duration_seconds > 0) {
    out.dur = concept.default_min_duration_seconds;
  }
  if (Array.isArray(concept.tags) && concept.tags.length) {
    out.tag = concept.tags.slice(0, 3);
  }
  return out;
}

function buildHouseGraph(locations: PlannerLocationContext[]) {
  const ZONE_KEYS: Record<PlannerLocationContext["zone"], string> = {
    ground_floor: "g",
    upstairs: "u",
    basement: "b",
    outside: "o",
    vehicle: "v",
    external: "e",
    other: "x",
  };
  const ZONE_LABELS: Record<PlannerLocationContext["zone"], string> = {
    ground_floor: "Ground Floor",
    upstairs: "Upstairs",
    basement: "Basement",
    outside: "Outside",
    vehicle: "Vehicle",
    external: "External",
    other: "Other",
  };
  const usedZones = new Set<PlannerLocationContext["zone"]>();
  const l = locations.map((loc) => {
    usedZones.add(loc.zone);
    return { id: loc.short_code, n: loc.label, z: ZONE_KEYS[loc.zone] };
  });
  const z: Record<string, string> = {};
  for (const zone of usedZones) z[ZONE_KEYS[zone]] = ZONE_LABELS[zone];
  return { z, l };
}

function buildDayTemplateSkeleton(template: DayTemplate | null): string {
  if (!template || !template.blocks.length) {
    return "(no day_template applies to this date — plan from scratch but ensure ZERO empty time)";
  }
  const lines = template.blocks.map((b) => {
    const span = b.endTime ? `${b.startTime}–${b.endTime}` : b.startTime;
    const mapped = b.activityConceptId
      ? ` concept_id=${b.activityConceptId}`
      : " concept_id=(unmapped)";
    return `- ${span} [${b.blockKind.toUpperCase()}]${mapped} ${b.title}${b.notes ? ` :: ${b.notes}` : ""}`;
  });
  return `Template: "${template.name}"\n${lines.join("\n")}`;
}

function buildMetricDefsBlock(
  defs: Array<{ metric_key: string; label: string; scale_min: number; scale_max: number }>,
): string {
  if (!defs.length) return "(no custom day metrics defined)";
  return defs
    .map((d) => `- ${d.metric_key} ("${d.label}"): scale ${d.scale_min}–${d.scale_max}`)
    .join("\n");
}

function buildCurrentQueueBlock(items: AiDraftInput["currentQueue"]): string {
  if (!items || !items.length) return "(no existing draft — generating fresh)";
  return items
    .slice(0, 60)
    .map(
      (i, idx) =>
        `${idx + 1}. ${i.startTime ?? "--:--"} [${i.daySegment ?? "?"}] ${i.label}${i.status ? ` (${i.status})` : ""}`,
    )
    .join("\n");
}

function inferSegmentFromTime(value: string | null | undefined): DaySegment {
  const hour = Number((value ?? "").slice(0, 2));
  if (!Number.isFinite(hour)) return "morning";
  if (hour < 10) return "morning";
  if (hour < 12) return "late_morning";
  if (hour < 14) return "noon";
  if (hour < 18) return "afternoon";
  return "evening";
}

function pickConceptForTemplateBlock(
  block: DayTemplate["blocks"][number],
  concepts: PlannerConceptContext[],
): PlannerConceptContext | null {
  if (block.activityConceptId) {
    const exact = concepts.find((concept) => concept.id === block.activityConceptId);
    if (exact) return exact;
  }
  const haystack = `${block.title} ${block.notes ?? ""} ${block.blockKind}`.toLowerCase();
  const kindHints: Record<string, string[]> = {
    meal: ["essen", "meal", "frühstück", "mittag", "abend", "snack"],
    sleep: ["schlaf", "sleep", "ruhe", "pause"],
    transition: ["anziehen", "waschen", "transition", "vorbereiten", "packen"],
    therapy: ["therapie", "therapy", "medizin", "termin"],
    school: ["schule", "school", "lernen"],
    free: ["spiel", "freizeit", "play", "pause"],
  };
  const needles = [
    ...haystack.split(/[^\p{L}\p{N}]+/u),
    ...(kindHints[block.blockKind] ?? []),
  ].filter((word) => word.length >= 3);
  return (
    concepts.find((concept) => {
      const label = `${concept.label} ${(concept.tags ?? []).join(" ")}`.toLowerCase();
      return needles.some((needle) => label.includes(needle) || needle.includes(label));
    }) ??
    concepts.find((concept) => concept.cognitive_load_int === 1) ??
    concepts[0] ??
    null
  );
}

function buildTemplateFallbackDraftItems(
  template: DayTemplate | null,
  concepts: PlannerConceptContext[],
): AiDraftToolItem[] {
  const blocks = template?.blocks ?? [];
  if (blocks.length) {
    const fallbackItems: AiDraftToolItem[] = [];
    for (const block of blocks) {
      const concept = pickConceptForTemplateBlock(block, concepts);
      if (!concept) continue;
      fallbackItems.push({
        activity_concept_id: concept.id,
        source: "template",
        day_segment: inferSegmentFromTime(block.startTime),
        start_time: normalizeTimeAnchor(block.startTime),
        end_time: normalizeTimeAnchor(block.endTime ?? undefined),
        min_duration_seconds: concept.default_min_duration_seconds ?? undefined,
        rationale: `Template fallback: ${block.title}`,
        location_id: concept.location_id ?? undefined,
        cognitive_load: concept.cognitive_load_int ?? undefined,
      });
    }
    return fallbackItems;
  }
  return concepts.slice(0, 8).map((concept, index) => ({
    activity_concept_id: concept.id,
    source: "ai",
    day_segment: (["morning", "late_morning", "noon", "afternoon", "evening"] as DaySegment[])[
      Math.min(index, 4)
    ],
    min_duration_seconds: concept.default_min_duration_seconds ?? undefined,
    rationale: "Fallback draft from available concepts",
    location_id: concept.location_id ?? undefined,
    cognitive_load: concept.cognitive_load_int ?? undefined,
  }));
}

function normalizeAiDraftToolItem(item: AiDraftToolItem): AiDraftToolItem {
  return {
    activity_concept_id: item.activity_concept_id ?? item.activityConceptId ?? "",
    source: item.source,
    day_segment: item.day_segment ?? item.daySegment ?? "morning",
    start_time: item.start_time ?? item.startTime,
    end_time: item.end_time ?? item.endTime,
    min_duration_seconds: item.min_duration_seconds ?? item.minDurationSeconds,
    rationale: item.rationale,
    location_id: item.location_id ?? item.locationId,
    cognitive_load: item.cognitive_load ?? item.cognitiveLoad,
  };
}

function buildTemplateBackboneDraftItems(
  template: DayTemplate | null,
  concepts: PlannerConceptContext[],
): AiDraftToolItem[] {
  const blocks = template?.blocks ?? [];
  if (!blocks.length) return [];
  const items: AiDraftToolItem[] = [];
  for (const block of blocks) {
    const concept = pickConceptForTemplateBlock(block, concepts);
    if (!concept) continue;
    items.push({
      activity_concept_id: concept.id,
      source: "template" as const,
      day_segment: inferSegmentFromTime(block.startTime),
      start_time: normalizeTimeAnchor(block.startTime) ?? undefined,
      end_time: normalizeTimeAnchor(block.endTime ?? undefined) ?? undefined,
      min_duration_seconds: concept.default_min_duration_seconds ?? undefined,
      rationale: `Template backbone: ${block.title}`,
      location_id: concept.location_id ?? undefined,
      cognitive_load: concept.cognitive_load_int ?? undefined,
    });
  }
  return items;
}

function mergeTemplateBackboneWithAiItems(
  template: DayTemplate | null,
  aiItems: AiDraftToolItem[],
  concepts: PlannerConceptContext[],
): AiDraftToolItem[] {
  const backbone = buildTemplateBackboneDraftItems(template, concepts);
  if (!backbone.length) return aiItems;
  const anchorKeys = new Set(
    backbone.map(
      (item) => `${item.activity_concept_id}|${normalizeTimeAnchor(item.start_time) ?? ""}`,
    ),
  );
  const fillerCounts = new Map<string, number>();
  const fillers = aiItems.filter((item) => {
    const key = `${item.activity_concept_id}|${normalizeTimeAnchor(item.start_time) ?? ""}`;
    if (anchorKeys.has(key)) return false;
    const count = fillerCounts.get(item.activity_concept_id) ?? 0;
    if (count >= 2) return false;
    fillerCounts.set(item.activity_concept_id, count + 1);
    return true;
  });
  return [...backbone, ...fillers];
}

function buildAiPlannerTaskPrompt(
  input: AiDraftInput,
  concepts: PlannerConceptContext[],
  locations: PlannerLocationContext[],
  logbook: unknown[],
  template: DayTemplate | null,
  metricDefs: Array<{ metric_key: string; label: string; scale_min: number; scale_max: number }>,
  scheduledFor: string,
  fixedAnchors: Array<{
    start_time: string | null;
    end_time: string | null;
    label: string;
    day_segment: string | null;
  }> = [],
  capacityMap: DayCapacityMap | null = null,
) {
  const locationShortCodeById = new Map<string, number>();
  for (const loc of locations) locationShortCodeById.set(loc.id, loc.short_code);
  const enrichedConcepts = concepts.map((c) => summarizeConceptForLLM(c, locationShortCodeById));
  const houseGraph = buildHouseGraph(locations);

  // No .slice() ceiling — Gemini handles large contexts. Identity preamble,
  // child profile, language lock and caregiver block are added by
  // composeSystemPrompt(); this function only returns the task-specific body.
  return `# TASK: DAILY PLAN DRAFT (Tick-Tock Planner)

You are drafting Elija's plan for ${scheduledFor}. The plan MUST cover the
entire active day with ZERO empty/unplanned gaps — empty time triggers a
predictive-coding error and causes massive stress. If a block in the day
template is broad ("free play"), still emit a concrete activity for it.

Transition granularity: ${input.transitionGranularity}
- low: main events only.
- medium: include major transitions between contexts.
- high: include logical spatial micro-transitions (e.g. Garden -> hallway -> Bathroom) when matching concepts exist.

Concept short keys: id=activity_concept_id, k=concept_key, n=label,
loc=location.short_code (resolve via HOUSE_GRAPH.l[*].id),
load=cognitive_load (1=easy, 2=medium, 3=hard; null treated as 2),
nrg=energy_impact (charge | drain | neutral; charge regulates the child,
drain costs brain power), foc=hyperfocus_risk (sticky activity), sup=
requires_transition_support (cannot switch in/out alone), dur=min seconds.
Missing keys mean default (no location, neutral, false, etc.).

ROUTING RULES (MATHEMATICAL — apply in this order):

1. SPATIAL COST. For consecutive items A,B with locations a,b:
   - same loc                    -> cost 0
   - different loc, same zone    -> cost 1
   - different loc, different zone -> cost 2
   Minimise total spatial cost across the day. Group items in the same loc
   together. When you must move, prefer a step that shares the next zone.

2. ENERGY LEDGER. Maintain a running score E starting at 0:
   - nrg=charge -> E += 1
   - nrg=drain  -> E -= 1
   - nrg=neutral or missing -> E unchanged
   E MUST NOT drop below -2. If the next candidate would breach -2, FIRST
   insert a charge item (or a low-load item in a calm location).

3. HYPERFOCUS INERTIA. If the previous item has foc=true, the next item
   MUST be either (a) another foc=true in the same loc, or (b) a biological
   anchor (mealtime / bathroom). NEVER a cold cognitive jump out of focus.

4. TRANSITION SUPPORT. If the next item has sup=true and crosses zones,
   prepend a bridge concept (transport / preparation) when one exists in
   AVAILABLE_CONCEPTS. If no bridge concept exists, lower confidence and add
   a string to "warnings" describing the missing bridge.

5. COGNITIVE LOAD SHAPING. Open with load=1. Escalate to load=2 only after
   E >= 0. Allow load=3 only after E >= 0 AND not directly after another
   load=3. ALWAYS follow load=3 with load=1 recovery. Use the trailing
   LOGBOOK_LAST_7_DAYS to detect sleep debt or mood decline: if multiple
   recent entries show sleep_rating <= 2 OR mood_rating <= 2, cap load at 2
   and require one extra charge slot per day_segment.

6. TEMPLATE ANCHORING. The DAY_TEMPLATE_SKELETON below defines anchored
   time blocks (school, meals, therapy). NEVER reschedule template blocks
   to a different time — only fill the spaces between/within them with
   appropriate activity_concepts.

OUTPUT RULES:
- Only use id values from AVAILABLE_CONCEPTS. Do not invent concepts.
- day_segment in: morning, late_morning, noon, afternoon, evening.
- Use HH:mm for time anchors or omit them.
- Set "location_id" on each item to the concept's location_id (or null).
- Set "cognitive_load" as an integer 1, 2, or 3 (mirror the concept's load).
- In "rationale", briefly state WHICH rule above drove the choice.

MANUAL_CONTEXT (parent input for this draft):
${input.manualContext || "(no extra parent context)"}

DAY_TEMPLATE_SKELETON (anchor around these — do not move them):
${buildDayTemplateSkeleton(template)}

DAY_METRIC_DEFINITIONS:
${buildMetricDefsBlock(metricDefs)}

CURRENT_QUEUE (existing items — preserve completed ones, refine the rest):
${buildCurrentQueueBlock(input.currentQueue)}

FIXED_ANCHORS (locked items — DO NOT MOVE OR REPLACE; plan around them):
${fixedAnchors.length === 0 ? "(none)" : JSON.stringify(fixedAnchors)}

CAPACITY_BUDGET (segment-by-segment free minutes between fixed anchors):
${capacityMap ? buildCapacityBudgetBlock(capacityMap) : "(capacity unavailable — assume a normal day budget)"}

HOUSE_GRAPH:
${JSON.stringify(houseGraph)}

AVAILABLE_CONCEPTS:
${JSON.stringify(enrichedConcepts)}

LOGBOOK_LAST_7_DAYS (sleep, mood, free-text — detect trends):
${JSON.stringify(logbook)}`;
}

function extractAiDraftItems(aiData: unknown): { items: AiDraftToolItem[]; warnings: string[] } {
  const response = aiData as {
    choices?: Array<{
      message?: { tool_calls?: Array<{ function?: { arguments?: string | unknown } }> };
    }>;
  };
  const rawArguments = response.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!rawArguments) throw new Error("ai-draft-invalid-output");
  const parsed = typeof rawArguments === "string" ? JSON.parse(rawArguments) : rawArguments;
  const payload = parsed as { items?: unknown[]; warnings?: unknown[] };
  return {
    items: Array.isArray(payload.items) ? (payload.items as AiDraftToolItem[]) : [],
    warnings: Array.isArray(payload.warnings) ? payload.warnings.map(String) : [],
  };
}

/**
 * Service-role variant for the rolling-horizon cron and other server-internal
 * callers. Resolves an active admin user_id for the family and runs the same
 * draft pipeline without requiring a JWT.
 */
export async function generateAdminPlannerDraftAsService(familyId: string, input: AiDraftInput) {
  const client = supabaseAdmin as any;
  const { data: roles } = await client
    .from("user_roles")
    .select("user_id")
    .eq("family_id", familyId)
    .eq("role", "admin")
    .eq("is_deleted", false)
    .limit(1);
  const userId = (roles?.[0]?.user_id as string | undefined) ?? null;
  if (!userId) throw new Error("planner-service-no-admin-user");
  return runPlannerDraft({ familyId, userId }, input);
}

export async function generateAdminPlannerDraft(accessToken: string, input: AiDraftInput) {
  const admin = await getVerifiedAdminFamily(accessToken);
  return runPlannerDraft({ familyId: admin.familyId, userId: admin.userId }, input);
}

async function runPlannerDraft(admin: { familyId: string; userId: string }, input: AiDraftInput) {
  const scheduledFor = input.scheduledFor ?? elijaDayKey();
  const since = new Date();
  since.setDate(since.getDate() - 7); // 7-day trailing window per Phase 1 refinement
  const sinceDate = since.toISOString().slice(0, 10);
  const targetDate = new Date(`${scheduledFor}T12:00:00Z`);

  // Honour day-level lock: refuse to overwrite a manually-locked plan.
  const { data: existingDay } = await (supabaseAdmin as any)
    .from("planned_days")
    .select("id, is_locked, day_type")
    .eq("family_id", admin.familyId)
    .eq("plan_date", scheduledFor)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existingDay?.is_locked) {
    return { ok: false as const, locked: true as const, scheduledFor };
  }
  const resolvedDayType = (existingDay?.day_type ?? "standard") as
    | "standard"
    | "holiday_home"
    | "holiday_trip"
    | "holiday_transit";

  // Pre-fetch fixed anchors (locked items) to pass to the AI as hard constraints
  // and to carry forward verbatim into the regenerated planned_day.
  let fixedAnchors: Array<{
    start_time: string | null;
    end_time: string | null;
    label: string;
    day_segment: string | null;
  }> = [];
  let preservedItems: PlannedDayItemPayload[] = [];
  if (input.preserveCompleted && existingDay?.id) {
    // Phase 7 — preserve EVERY non-AI item (manual, template, calendar)
    // plus any explicitly-locked AI item. AI fillers without a lock are
    // the only thing the regenerator may overwrite.
    const { data: anchors } = await (supabaseAdmin as any)
      .from("planned_day_items")
      .select(
        "position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, cognitive_load, location_id, ai_rationale, source, is_locked",
      )
      .eq("planned_day_id", existingDay.id)
      .eq("is_deleted", false)
      .or("is_locked.eq.true,source.in.(manual,template,calendar)");
    const rows = (anchors ?? []) as any[];
    fixedAnchors = rows.map((r) => ({
      start_time: r.start_time,
      end_time: r.end_time,
      label: r.label,
      day_segment: r.day_segment,
    }));
    preservedItems = rows.map((r) => ({
      position: r.position ?? 0,
      day_segment: (r.day_segment ?? "morning") as DaySegment,
      start_time: r.start_time,
      end_time: r.end_time,
      activity_concept_id: r.activity_concept_id ?? null,
      concept_key: r.concept_key ?? null,
      label: r.label,
      symbol: r.symbol ?? null,
      min_duration_seconds: r.min_duration_seconds ?? 0,
      cognitive_load: r.cognitive_load ?? null,
      location_id: r.location_id ?? null,
      ai_rationale: r.ai_rationale ?? null,
      source: (r.source ?? "manual") as "template" | "ai" | "manual" | "calendar",
      is_locked: !!r.is_locked,
    }));
  }

  const [
    { data: concepts },
    { data: locationRows },
    { data: logbook },
    symbols,
    childProfile,
    template,
    { data: metricDefs },
  ] = await Promise.all([
    supabaseAdmin
      .from("activity_concepts")
      .select(
        "id, concept_key, label, tags, default_min_duration_seconds, location_id, energy_impact, hyperfocus_risk, requires_transition_support, cognitive_load_int",
      )
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      // Micro-steps are not plannable activities.
      .is("parent_concept_id", null)
      .order("label", { ascending: true }),
    supabaseAdmin
      .from("locations")
      .select("id, label, zone, short_code")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false),
    supabaseAdmin
      .from("daily_logbook_entries")
      .select("entry_date, sleep_rating, mood_rating, notes")
      .eq("family_id", admin.familyId)
      .gte("entry_date", sinceDate)
      .eq("is_deleted", false)
      .order("entry_date", { ascending: false })
      .limit(7),
    getDeviceActiveSymbols(admin.familyId),
    getActiveChildProfile(admin.familyId),
    resolveDayTemplate(admin.familyId, targetDate, resolvedDayType),
    (supabaseAdmin as any)
      .from("day_metric_definitions")
      .select("metric_key, label, scale_min, scale_max")
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("sort_order", { ascending: true }),
  ]);

  const conceptRows = (concepts ?? []) as unknown as PlannerConceptContext[];
  const locationContexts = (locationRows ?? []) as unknown as PlannerLocationContext[];
  if (!conceptRows.length) throw new Error("planner-concepts-required");
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("ai-generation-not-configured");

  // v4 — compute the day's capacity map from the preserved fixed anchors so
  // the AI knows exactly how many free minutes per segment it may fill. The
  // map is `nowMin`-aware only for today's plan (future days have no clip).
  const todayIso = getElijaTodayIso();
  const nowMin =
    scheduledFor === todayIso
      ? (() => {
          const d = new Date();
          return d.getHours() * 60 + d.getMinutes();
        })()
      : undefined;
  const capacityMap = getDayCapacityMap(preservedItems.map(preservedItemToQueueItem), nowMin);

  const taskBody = buildAiPlannerTaskPrompt(
    input,
    conceptRows,
    locationContexts,
    logbook ?? [],
    template,
    (metricDefs ?? []) as Array<{
      metric_key: string;
      label: string;
      scale_min: number;
      scale_max: number;
    }>,
    scheduledFor,
    fixedAnchors,
    capacityMap,
  );
  // Identity preamble + language lock + child profile come from composeSystemPrompt —
  // single chokepoint shared with all other AI surfaces (Bear, agentBrain, orchestrator).
  const { prompt: systemPrompt } = await composeSystemPrompt(admin.familyId, taskBody, {
    childProfileBlock: buildChildProfileBlock(childProfile),
  });

  const aiResponse = await aiGatewayFetch(
    AI_CHAT_URL,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: AI_PLANNER_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Generate the draft plan for ${scheduledFor}.` },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "propose_daily_plan",
              description: "Return a reviewable ElijaOS planner draft.",
              parameters: {
                type: "object",
                properties: {
                  items: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        activity_concept_id: { type: "string" },
                        day_segment: {
                          type: "string",
                          enum: ["morning", "late_morning", "noon", "afternoon", "evening"],
                        },
                        start_time: { type: "string" },
                        end_time: { type: "string" },
                        min_duration_seconds: { type: "integer", minimum: 0 },
                        rationale: { type: "string" },
                        location_id: { type: "string" },
                        cognitive_load: { type: "integer", enum: [1, 2, 3] },
                      },
                    },
                  },
                  warnings: { type: "array", items: { type: "string" } },
                },
                required: ["items"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "propose_daily_plan" } },
      }),
    },
    { familyId: admin.familyId, trigger: "user" },
  );
  if (aiResponse.status === 429) throw new Error("ai-generation-rate-limited");
  if (aiResponse.status === 402) throw new Error("ai-generation-credits-required");
  if (!aiResponse.ok) {
    const detail = await aiResponse.text().catch(() => "");
    console.error("[planner] ai-draft-generation-failed", aiResponse.status, detail);
    throw new Error(`ai-draft-generation-failed (${aiResponse.status}): ${detail.slice(0, 800)}`);
  }

  const parsedDraft = extractAiDraftItems(await aiResponse.json());
  let items = mergeTemplateBackboneWithAiItems(
    template,
    parsedDraft.items.map(normalizeAiDraftToolItem).filter((item) => item.activity_concept_id),
    conceptRows,
  );
  const warnings = [...parsedDraft.warnings];
  if (template?.blocks.length) warnings.push("template-backbone-enforced");

  // v4 — server-side capacity validator. Reject AI-proposed flexible items
  // whose summed `min_duration_seconds` would overfill the day's remaining
  // free capacity. Template-backbone rows are exempt (the prompt anchors
  // around them and the validator only governs net-new AI output).
  const aiOnlyItems = items.filter((it) => it.source !== "template");
  const capacityVerdict = validateAiPlanCapacity(
    aiOnlyItems.map((it) => ({ minDurationSeconds: it.min_duration_seconds ?? 0 })),
    capacityMap,
  );
  if (!capacityVerdict.ok) {
    const dropCount = capacityVerdict.rejected.length;
    const overshootMin = capacityVerdict.proposedMin - capacityVerdict.freeBudgetMin;
    console.error(
      "[planner] capacity-validator rejected",
      JSON.stringify({
        scheduledFor,
        familyId: admin.familyId,
        originCron: input.originCron ?? null,
        freeBudgetMin: capacityVerdict.freeBudgetMin,
        proposedMin: capacityVerdict.proposedMin,
        overshootMin,
        dropped: dropCount,
      }),
    );
    warnings.push(`capacity-rejected:${dropCount}-items-over-budget-by-${overshootMin}m`);
    // Keep only the accepted AI items + all template rows (in original order).
    const acceptedSet = new Set(capacityVerdict.accepted);
    let aiIdx = 0;
    items = items.filter((it) => {
      if (it.source === "template") return true;
      const probe = { minDurationSeconds: it.min_duration_seconds ?? 0 };
      const keep = acceptedSet.has(
        capacityVerdict.accepted[aiIdx] &&
          probe.minDurationSeconds === capacityVerdict.accepted[aiIdx].minDurationSeconds
          ? capacityVerdict.accepted[aiIdx]
          : probe,
      );
      if (keep) aiIdx++;
      return keep;
    });
    // Fallback to deterministic positional drop if Set-based filter
    // misaligned (e.g. duplicate durations). This rebuilds `items` strictly
    // by acceptance order from `aiOnlyItems`.
    if (items.filter((it) => it.source !== "template").length !== capacityVerdict.accepted.length) {
      const kept: typeof items = [];
      let cursor = 0;
      for (const it of items) {
        if (it.source === "template") {
          kept.push(it);
          continue;
        }
        if (cursor < capacityVerdict.accepted.length) {
          kept.push(it);
          cursor++;
        }
      }
      items = kept;
    }
  }

  if (!items.length) {
    warnings.push("ai-returned-empty-plan-used-template-fallback");
    items = buildTemplateFallbackDraftItems(template, conceptRows);
  }
  if (!items.length) throw new Error("ai-draft-empty-plan");
  const conceptsById = new Map(conceptRows.map((concept) => [concept.id, concept]));
  const symbolsByConcept = new Map(
    symbols.activeSymbols.map((symbol) => [symbol.conceptId, symbol]),
  );
  const draftId = `ai-${randomUUID()}`;
  const promptHash = sha256(systemPrompt);
  const normalizedItems = items
    .map((item, modelIndex) => ({
      item,
      concept: conceptsById.get(item.activity_concept_id),
      modelIndex,
    }))
    .filter((entry) => entry.concept)
    .sort((a, b) => {
      const segmentDelta =
        daySegmentIndex(a.item.day_segment) - daySegmentIndex(b.item.day_segment);
      if (segmentDelta) return segmentDelta;
      return (
        (normalizeTimeAnchor(a.item.start_time) ?? "99:99").localeCompare(
          normalizeTimeAnchor(b.item.start_time) ?? "99:99",
        ) || a.modelIndex - b.modelIndex
      );
    })
    .map((entry, position) => {
      const concept = entry.concept!;
      const symbol = symbolsByConcept.get(concept.concept_key);
      const rationale = (entry.item.rationale ?? "").trim();
      return {
        id: `${draftId}-${position}`,
        conceptId: concept.concept_key,
        label: concept.label,
        symbol: symbol?.glyph ?? "□",
        status: position === 0 ? "active" : position === 1 ? "next" : "later",
        position,
        daySegment: normalizeDaySegment(entry.item.day_segment),
        startTime: normalizeTimeAnchor(entry.item.start_time),
        endTime: normalizeTimeAnchor(entry.item.end_time),
        minDurationSeconds:
          entry.item.min_duration_seconds ?? concept.default_min_duration_seconds ?? undefined,
        updatedAt: new Date().toISOString(),
        aiRationale: rationale ? rationale : undefined,
      } satisfies PlannerQueueItem;
    });

  // Persist into planned_days / planned_day_items so the rolling-horizon
  // cron and the live regenerator have a durable target to read/diff.
  try {
    await persistPlannedDay({
      familyId: admin.familyId,
      userId: admin.userId,
      planDate: scheduledFor,
      template,
      source: input.source ?? "ai",
      model: AI_PLANNER_MODEL,
      promptHash,
      items: items
        .map((it, idx) => {
          const concept = conceptsById.get(it.activity_concept_id);
          if (!concept) return null;
          const symbol = symbolsByConcept.get(concept.concept_key);
          const finalSource: "template" | "ai" = it.source === "template" ? "template" : "ai";
          // v4 — idempotency tag on cron-produced AI rows. The cron's next
          // tick can DELETE WHERE metadata->>'origin' LIKE 'ai:<cron>:%'
          // AND status='later' AND NOT is_locked.
          const metadata: Record<string, unknown> | null =
            finalSource === "ai" && input.originCron
              ? { origin: buildOriginTag(input.originCron, scheduledFor) }
              : null;
          return {
            position: idx,
            day_segment: normalizeDaySegment(it.day_segment),
            start_time: normalizeTimeAnchor(it.start_time) ?? null,
            end_time: normalizeTimeAnchor(it.end_time) ?? null,
            activity_concept_id: concept.id,
            concept_key: concept.concept_key,
            label: concept.label,
            symbol: symbol?.glyph ?? null,
            min_duration_seconds:
              it.min_duration_seconds ?? concept.default_min_duration_seconds ?? 0,
            cognitive_load: it.cognitive_load ?? concept.cognitive_load_int ?? null,
            location_id: concept.location_id,
            ai_rationale: (it.rationale ?? "").trim() || null,
            source: finalSource,
            metadata,
          };
        })
        .filter((x): x is NonNullable<typeof x> => !!x),
      preservedItems,
    });
  } catch (persistErr) {
    console.error("[planner] persistPlannedDay failed", persistErr);
    const detail = persistErr instanceof Error ? persistErr.message : String(persistErr);
    throw new Error(`planner-persist-failed: ${detail}`);
  }

  await logPlannerAudit(
    admin.familyId,
    admin.userId,
    "planner_draft_generated",
    {
      draft_id: draftId,
      model: AI_PLANNER_MODEL,
      prompt_hash: promptHash,
      transition_granularity: input.transitionGranularity,
      scheduled_for: scheduledFor,
      concept_count: conceptRows.length,
      concepts_with_location_id: conceptRows.filter((c) => !!c.location_id).length,
      concepts_with_cognitive_load: conceptRows.filter((c) => !!c.cognitive_load_int).length,
      concepts_with_energy_impact: conceptRows.filter((c) => !!c.energy_impact).length,
      concepts_with_hyperfocus: conceptRows.filter((c) => !!c.hyperfocus_risk).length,
      concepts_with_transition_support: conceptRows.filter((c) => !!c.requires_transition_support)
        .length,
      house_graph_location_count: locationContexts.length,
      house_graph_zone_count: new Set(locationContexts.map((l) => l.zone)).size,
      prompt_payload_bytes: systemPrompt.length,
      logbook_days: logbook?.length ?? 0,
      template_id: template?.id ?? null,
      template_block_count: template?.blocks.length ?? 0,
      child_profile_present: !!childProfile,
      metric_defs_count: metricDefs?.length ?? 0,
      source: input.source ?? "ai",
      warnings,
    },
    { item_count: normalizedItems.length },
  );

  return {
    ok: true,
    draftId,
    scheduledFor,
    items: normalizedItems,
    warnings,
    contextSummary: {
      conceptsUsed: normalizedItems.length,
      logbookDays: logbook?.length ?? 0,
      transitionGranularity: input.transitionGranularity,
      templateName: template?.name ?? null,
      childProfilePresent: !!childProfile,
      promptBytes: systemPrompt.length,
    },
  };
}

type PlannedDayItemPayload = {
  position: number;
  day_segment: DaySegment;
  start_time: string | null;
  end_time: string | null;
  activity_concept_id: string | null;
  concept_key: string | null;
  label: string;
  symbol: string | null;
  min_duration_seconds: number;
  cognitive_load: number | null;
  location_id: string | null;
  ai_rationale: string | null;
  source: "template" | "ai" | "manual" | "calendar";
  is_locked?: boolean;
  /** v4 — `metadata.origin` for cron idempotency (see aiOriginIdempotency.ts). */
  metadata?: Record<string, unknown> | null;
};

/**
 * v4 — minimal projection of a preserved planned_day_items payload into the
 * `PlannerQueueItem` shape that `getDayCapacityMap` expects. Only fields
 * actually read by the waterfall engine are populated.
 */
function preservedItemToQueueItem(p: PlannedDayItemPayload): PlannerQueueItem {
  return {
    id: `preserved-${p.position}`,
    conceptId: p.concept_key ?? "",
    label: p.label,
    symbol: p.symbol ?? "",
    status: "later",
    position: p.position,
    daySegment: p.day_segment,
    startTime: p.start_time ?? undefined,
    endTime: p.end_time ?? undefined,
    minDurationSeconds: p.min_duration_seconds,
    estimatedDurationMinutes:
      p.min_duration_seconds > 0 ? Math.ceil(p.min_duration_seconds / 60) : undefined,
    startTimeIsFixed: !!p.start_time && !!p.is_locked,
    updatedAt: new Date().toISOString(),
  };
}

type PersistPlannedDayInput = {
  familyId: string;
  userId: string;
  planDate: string;
  template: DayTemplate | null;
  source: "manual" | "ai" | "cron";
  model: string;
  promptHash: string;
  items: Array<PlannedDayItemPayload>;
  /** Locked items to carry forward verbatim (alongside the new AI items). */
  preservedItems?: Array<PlannedDayItemPayload>;
};

async function persistPlannedDay(input: PersistPlannedDayInput) {
  const client = supabaseAdmin as any;

  const { data: existing } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", input.familyId)
    .eq("plan_date", input.planDate)
    .eq("is_deleted", false)
    .maybeSingle();

  if (existing?.is_locked) return;

  if (existing) {
    await client
      .from("planned_days")
      .update({ is_deleted: true, updated_by: input.userId })
      .eq("id", existing.id)
      .eq("family_id", input.familyId);
  }

  const { data: inserted, error: insertErr } = await client
    .from("planned_days")
    .insert({
      family_id: input.familyId,
      plan_date: input.planDate,
      status: "draft",
      template_id: input.template?.id ?? null,
      source: input.source,
      model: input.model,
      prompt_hash: input.promptHash,
      generated_at: new Date().toISOString(),
      generated_by: input.userId,
      created_by: input.userId,
      updated_by: input.userId,
    })
    .select("id")
    .single();
  if (insertErr || !inserted) {
    throw new Error(`planned-day-insert-failed: ${insertErr?.message ?? "unknown"}`);
  }

  const allItems = [...(input.preservedItems ?? []), ...input.items];
  if (!allItems.length) return;
  const { error: itemsErr } = await client.from("planned_day_items").insert(
    allItems.map((it, idx) => ({
      planned_day_id: inserted.id,
      family_id: input.familyId,
      ...it,
      position: idx,
    })),
  );
  if (itemsErr) {
    throw new Error(`planned-day-items-insert-failed: ${itemsErr.message}`);
  }
}

/**
 * Toggle the manual lock on a planned_day. When locked, the cron and
 * regenerator skip the day until it is unlocked.
 */
export async function setPlannedDayLock(accessToken: string, planDate: string, isLocked: boolean) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: existing } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!existing) {
    await client.from("planned_days").insert({
      family_id: admin.familyId,
      plan_date: planDate,
      status: "draft",
      source: "manual",
      is_locked: isLocked,
      created_by: admin.userId,
      updated_by: admin.userId,
    });
  } else {
    await client
      .from("planned_days")
      .update({ is_locked: isLocked, updated_by: admin.userId })
      .eq("id", existing.id);
  }
  await logPlannerAudit(admin.familyId, admin.userId, "planned_day_lock_toggled", {
    plan_date: planDate,
    is_locked: isLocked,
  });
  return { ok: true, planDate, isLocked };
}

/**
 * Read planned_days (with items) for a date range. Used by the queue/live
 * views to render the rolling 3-day horizon.
 */
export async function getPlannedDayRange(accessToken: string, fromDate: string, toDate: string) {
  const admin = await getVerifiedAdminFamily(accessToken);

  const client = supabaseAdmin as any;
  const { data: days } = await client
    .from("planned_days")
    .select(
      "id, plan_date, status, is_locked, source, model, generated_at, template_id, day_type, day_type_source",
    )
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .gte("plan_date", fromDate)
    .lte("plan_date", toDate)
    .order("plan_date", { ascending: true });
  const dayRows = (days ?? []) as Array<{ id: string; plan_date: string }>;
  if (!dayRows.length) return [];
  const ids = dayRows.map((d) => d.id);
  const { data: items } = await client
    .from("planned_day_items")
    .select(
      "id, planned_day_id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, cognitive_load, location_id, ai_rationale, source, is_locked",
    )
    .in("planned_day_id", ids)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const itemsByDay = new Map<string, any[]>();
  for (const it of (items ?? []) as any[]) {
    const arr = itemsByDay.get(it.planned_day_id) ?? [];
    arr.push(it);
    itemsByDay.set(it.planned_day_id, arr);
  }
  const persistedRows = dayRows.map((d) => ({ day: d, items: itemsByDay.get(d.id) ?? [] }));
  return persistedRows.sort((a: any, b: any) =>
    a.day.plan_date < b.day.plan_date ? -1 : a.day.plan_date > b.day.plan_date ? 1 : 0,
  );
}

/**
 * Inject a Google Calendar event as a locked planned_day_item, optionally
 * persisting it as a reusable activity_concept. Then re-draft the rest of
 * the day around it.
 */
export async function injectCalendarEvent(
  accessToken: string,
  payload: {
    planDate: string;
    startTime: string | null;
    endTime: string | null;
    title: string;
    notes: string | null;
    daySegment: DaySegment;
    energyImpact: "charge" | "drain" | "neutral" | null;
    cognitiveLoad: 1 | 2 | 3 | null;
    requiresTransitionSupport: boolean;
    hyperfocusRisk: boolean;
    saveAsConcept: boolean;
    locationId: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  let conceptId: string | null = null;
  let conceptKey: string | null = null;
  if (payload.saveAsConcept) {
    const key = `cal-${payload.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 40)}-${Date.now().toString(36)}`;
    const { data: inserted, error } = await client
      .from("activity_concepts")
      .insert({
        family_id: admin.familyId,
        concept_key: key,
        label: payload.title,
        category: "calendar",
        location_id: payload.locationId,
        energy_impact: payload.energyImpact,
        cognitive_load_int: payload.cognitiveLoad,
        requires_transition_support: payload.requiresTransitionSupport,
        hyperfocus_risk: payload.hyperfocusRisk,
        behavior_notes: payload.notes,
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id, concept_key")
      .single();
    if (error) throw new Error(`concept-create-failed: ${error.message}`);
    conceptId = inserted.id;
    conceptKey = inserted.concept_key;
  }

  // Ensure the planned_day exists (without overwriting if locked).
  const { data: existingDay } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", admin.familyId)
    .eq("plan_date", payload.planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  let plannedDayId = existingDay?.id as string | undefined;
  if (!plannedDayId) {
    const { data: newDay, error: dayErr } = await client
      .from("planned_days")
      .insert({
        family_id: admin.familyId,
        plan_date: payload.planDate,
        status: "draft",
        source: "manual",
        created_by: admin.userId,
        updated_by: admin.userId,
      })
      .select("id")
      .single();
    if (dayErr || !newDay) throw new Error(`planned-day-create-failed: ${dayErr?.message}`);
    plannedDayId = newDay.id;
  }

  // Insert the calendar item as locked.
  const { error: itemErr } = await client.from("planned_day_items").insert({
    planned_day_id: plannedDayId,
    family_id: admin.familyId,
    position: 0,
    day_segment: payload.daySegment,
    start_time: payload.startTime,
    end_time: payload.endTime,
    activity_concept_id: conceptId,
    concept_key: conceptKey,
    label: payload.title,
    symbol: null,
    min_duration_seconds: 0,
    cognitive_load: payload.cognitiveLoad,
    location_id: payload.locationId,
    ai_rationale: payload.notes,
    source: "calendar",
    is_locked: true,
  });
  if (itemErr) throw new Error(`planned-day-item-insert-failed: ${itemErr.message}`);

  await logPlannerAudit(admin.familyId, admin.userId, "calendar_event_injected", {
    plan_date: payload.planDate,
    title: payload.title,
    save_as_concept: payload.saveAsConcept,
  });

  // Re-draft the rest of the day around the locked anchor (best-effort).
  try {
    await runPlannerDraft(
      { familyId: admin.familyId, userId: admin.userId },
      {
        manualContext: `New calendar event injected: "${payload.title}" — replan the rest of the day around it.`,
        transitionGranularity: "medium",
        scheduledFor: payload.planDate,
        preserveCompleted: true,
        source: "manual",
      },
    );
  } catch (err) {
    console.error("[injectCalendarEvent] re-draft failed", err);
  }
  return { ok: true };
}

/**
 * Read the persisted active planned_day (with items) for a given date.
 * Used by the live view, the rolling-horizon cron (skip-if-exists check),
 * and Phase-2 regeneration UI.
 */
export async function getPlannedDay(familyId: string, planDate: string) {
  const client = supabaseAdmin as any;
  // The public demo must never show an empty today: a rebuild the worker
  // killed mid-way is repaired right here, before the read.
  if (familyId === DEMO_SANDBOX_FAMILY_ID) {
    try {
      const { healEmptySandboxToday } = await import("@/server/demoSandboxReset.server");
      await healEmptySandboxToday(planDate);
    } catch (err) {
      console.warn("[getPlannedDay] demo heal failed", err);
    }
  }
  const { data: day } = await client
    .from("planned_days")
    .select(
      "id, plan_date, status, template_id, source, model, generated_at, is_locked, day_type, cleared_at, flow_revision",
    )
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day) return null;

  await ensureFlatDayRoutines(familyId, day.id, planDate);

  const COLUMNS =
    "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, parent_item_id, is_routine, saved_routine_id, routine_color, cognitive_load, location_id, ai_rationale, source, is_locked, completed_at, completed_by, child_vetoed_at, metadata";

  const [{ data: items }, { data: vetoed }] = await Promise.all([
    client
      .from("planned_day_items")
      .select(COLUMNS)
      .eq("planned_day_id", day.id)
      .eq("is_deleted", false)
      .order("position", { ascending: true }),
    // The live plan is a PROTOCOL: a child veto soft-deletes the row but the
    // day must still show "this was refused at 08:12". Tombstones carrying
    // `child_vetoed_at` therefore come back read-only.
    client
      .from("planned_day_items")
      .select(COLUMNS)
      .eq("planned_day_id", day.id)
      .eq("is_deleted", true)
      .not("child_vetoed_at", "is", null)
      .order("position", { ascending: true }),
  ]);

  const merged = [...((items ?? []) as PlannedItemRow[]), ...((vetoed ?? []) as PlannedItemRow[])]
    .slice()
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  await attachConceptColors(client, merged);
  return { day, items: merged as any[] };
}

/**
 * List V2 templates with their item counts (and lightweight block previews).
 * V2 templates store items in `planned_day_items WHERE template_id = X`, NOT
 * in the legacy `day_template_blocks` table. The Live View / Queue dropdowns
 * use this to show real block counts so the "(0)" bug never returns.
 */
export async function listDayTemplatesWithItems(accessToken: string): Promise<
  Array<{
    id: string;
    name: string;
    blocks: Array<{
      id: string;
      label: string;
      isRoutine: boolean;
      parentItemId: string | null;
    }>;
  }>
> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: tpls } = await client
    .from("day_templates")
    .select("id, name")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("name", { ascending: true });
  const templates = (tpls ?? []) as Array<{ id: string; name: string }>;
  if (!templates.length) return [];
  const ids = templates.map((t) => t.id);
  const { data: items } = await client
    .from("planned_day_items")
    .select("id, template_id, label, is_routine, parent_item_id")
    .in("template_id", ids)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  const byTpl = new Map<
    string,
    Array<{ id: string; label: string; isRoutine: boolean; parentItemId: string | null }>
  >();
  for (const it of (items ?? []) as any[]) {
    const arr = byTpl.get(it.template_id) ?? [];
    arr.push({
      id: it.id,
      label: it.label,
      isRoutine: !!it.is_routine,
      parentItemId: it.parent_item_id ?? null,
    });
    byTpl.set(it.template_id, arr);
  }
  return templates.map((t) => ({ id: t.id, name: t.name, blocks: byTpl.get(t.id) ?? [] }));
}

async function upsertTemplate(familyId: string, userId: string, template: RoutineTemplate) {
  const cloudTemplateId = toStableTemplateId(familyId, template.id);

  // Gracefully skip empty templates (legacy corrupted rows) instead of
  // aborting the whole batch. Soft-delete the parent row so it stops polluting
  // future saves, then return.
  if (!template.items.length) {
    console.warn("[upsertTemplate] skipping empty template", {
      cloudTemplateId,
      label: template.label,
    });
    await supabaseAdmin
      .from("templates")
      .update({ is_deleted: true, updated_by: userId })
      .eq("id", cloudTemplateId)
      .eq("family_id", familyId);
    return;
  }

  // Resurrect the parent row in case a prior buggy run soft-deleted it.
  const { error: templateError } = await supabaseAdmin.from("templates").upsert({
    id: cloudTemplateId,
    family_id: familyId,
    name: template.label || "Routine",
    is_deleted: false,
    updated_by: userId,
    created_by: userId,
  });
  if (templateError) {
    console.error("[upsertTemplate] template upsert failed", { cloudTemplateId, templateError });
    throw new Error(`template-upsert-failed: ${serializePgError(templateError)}`);
  }

  const { error: deleteError } = await supabaseAdmin
    .from("template_items")
    .update({ is_deleted: true, updated_by: userId })
    .eq("template_id", cloudTemplateId)
    .eq("family_id", familyId);
  if (deleteError) {
    console.error("[upsertTemplate] item cleanup failed", { cloudTemplateId, deleteError });
    throw new Error(`template-items-cleanup-failed: ${serializePgError(deleteError)}`);
  }

  // Resolve each unique concept_key exactly once. Multiple template items can
  // legitimately share a concept (e.g. "Toilette" appearing morning + evening);
  // running ensureActivityConcept in parallel for each one would otherwise race
  // the UNIQUE (family_id, concept_key) constraint.
  const conceptIdByKey = new Map<string, Promise<string>>();
  for (const item of template.items) {
    if (!conceptIdByKey.has(item.conceptId)) {
      conceptIdByKey.set(item.conceptId, ensureActivityConcept(familyId, userId, item));
    }
  }

  const rows = await Promise.all(
    template.items.map(async (item, position) => ({
      family_id: familyId,
      template_id: cloudTemplateId,
      activity_concept_id: await conceptIdByKey.get(item.conceptId)!,
      position,
      min_duration_seconds: item.minDurationSeconds ?? 0,
      day_segment: normalizeDaySegment(item.daySegment),
      start_time: normalizeTimeAnchor(item.startTime) ?? null,
      end_time: normalizeTimeAnchor(item.endTime) ?? null,
      metadata: { symbol: item.symbol },
      is_deleted: false,
      created_by: userId,
      updated_by: userId,
    })),
  );

  const { error: itemsError } = await supabaseAdmin.from("template_items").insert(rows);
  if (itemsError) {
    console.error("[upsertTemplate] item insert failed", { cloudTemplateId, itemsError });
    throw new Error(`template-items-upsert-failed: ${serializePgError(itemsError)}`);
  }
}

export async function findDeviceSession(deviceToken: string) {
  const tokenHash = sha256(deviceToken);
  const { data, error } = await supabaseAdmin
    .from("device_sessions")
    .select("id, device_id, family_id, expires_at, is_deleted")
    .eq("session_token_hash", tokenHash)
    .eq("is_deleted", false)
    .maybeSingle();

  if (error || !data) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;

  // Phase 3 — Sliding expiry: any successful read pushes the expiry forward
  // by the full TTL. As long as the device is alive and syncing, it stays
  // authenticated. last_seen_at also moves so the admin "device online" UI
  // stays accurate.
  // HOTFIX: fire-and-forget so the snapshot read returns immediately. The
  // awaited UPDATE was serialising every snapshot behind a row-level lock
  // when the 10s poll + realtime + focus events stacked.
  const nowIso = new Date().toISOString();
  const nextExpiresAt = new Date(Date.now() + SLIDE_DEVICE_TOKEN_TTL_MS).toISOString();
  void supabaseAdmin
    .from("device_sessions")
    .update({ last_seen_at: nowIso, expires_at: nextExpiresAt })
    .eq("id", data.id)
    .then(({ error }) => {
      if (error) {
        // eslint-disable-next-line no-console
        console.warn("[findDeviceSession] sliding-TTL update failed (non-fatal)", error.message);
      }
    });

  return data;
}

export async function startDeviceSessionWithPin(pin: string): Promise<DeviceSessionResult> {
  const pinHash = fallbackPinHash(pin);
  const { data: devices, error } = await supabaseAdmin
    .from("elija_devices")
    .select("id, family_id, pin_hash, is_active, is_deleted")
    .eq("pin_hash", pinHash)
    .eq("is_active", true)
    .eq("is_deleted", false)
    .limit(1);

  if (error) return { ok: false, error: "cloud-unreachable" };
  const device = devices?.[0];
  if (!device) return { ok: false, error: "device-not-found" };

  assertSandboxAllowed(device.family_id as string, "device-pairing");
  const deviceToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + DEFAULT_DEVICE_TOKEN_TTL_HOURS * 60 * 60 * 1000,
  ).toISOString();
  const { error: sessionError } = await supabaseAdmin.from("device_sessions").insert({
    device_id: device.id,
    family_id: device.family_id,
    session_token_hash: sha256(deviceToken),
    expires_at: expiresAt,
    last_seen_at: new Date().toISOString(),
  });

  if (sessionError) return { ok: false, error: "session-create-failed" };

  return {
    ok: true,
    deviceToken,
    familyId: device.family_id,
    deviceId: device.id,
    expiresAt,
  };
}

/**
 * Phase 8 cutover — kid-view snapshot reads `planned_day_items` (single source
 * of truth, same rows the admin Plan/Live UI edits). If today's `planned_days`
 * is missing but the legacy `planner_items` table still has rows for today,
 * we lazily back-fill into a fresh `planned_days` + `planned_day_items` so the
 * iPad never sees an empty queue mid-deploy.
 */
type PlannedItemRow = {
  id: string;
  position: number | null;
  day_segment: string | null;
  start_time: string | null;
  end_time: string | null;
  activity_concept_id: string | null;
  concept_key: string | null;
  label: string;
  symbol: string | null;
  min_duration_seconds: number | null;
  estimated_duration_minutes: number | null;
  start_time_is_fixed: boolean | null;
  parent_item_id: string | null;
  is_routine: boolean | null;
  saved_routine_id?: string | null;
  routine_color: string | null;
  source: string;
  is_locked: boolean | null;
  ai_rationale: string | null;
  completed_at: string | null;
  child_vetoed_at?: string | null;
  energy_step_v2?: string | null;
  metadata?: Record<string, unknown> | null;
  updated_at: string;
  /** Set by `attachConceptColors` from `resolveItemDisplay`. */
  conceptVersion?: number | null;
  isOlderVersion?: boolean;
  activity_concepts:
    | { concept_key?: string; label?: string; color?: string | null }
    | Array<{ concept_key?: string; label?: string; color?: string | null }>
    | null;
  /** Flat color attached post-fetch via `attachConceptColors` (since
   *  planned_day_items has no FK to activity_concepts and PostgREST embed
   *  fails with PGRST200). */
  conceptColor?: string | null;
  childChoiceMode?: "free_choice" | "flexible" | "fixed_anchor";
};

/**
 * Two-step DataLoader for concept presentation: fetches color and choice mode for every
 * `activity_concept_id` referenced in `rows` and writes a flat
 * `conceptColor` field onto each row (validated against the pastel enum).
 * Avoids the unsupported `activity_concepts(color)` PostgREST embed.
 */
async function attachConceptColors(client: any, rows: PlannedItemRow[]): Promise<void> {
  if (!rows.length) return;
  const ids = Array.from(
    new Set(rows.map((r) => r.activity_concept_id).filter((v): v is string => !!v)),
  );
  if (!ids.length) return;
  type ConceptPresentation = {
    id: string;
    color: string | null;
    child_choice_mode: string | null;
    label?: string | null;
    version?: number | null;
  };
  // `*` so `version` is picked up once the concept-versioning migration is
  // applied, without a second query or a failing select before it.
  const { data } = await client.from("activity_concepts").select("*").in("id", ids);
  const conceptById = new Map<string, ConceptPresentation>(
    ((data ?? []) as ConceptPresentation[]).map((c) => [c.id, c]),
  );
  const allowed = new Set(["blue", "pink", "mint", "peach", "lavender"]);
  for (const row of rows) {
    const concept = row.activity_concept_id ? conceptById.get(row.activity_concept_id) : null;
    row.conceptColor =
      typeof concept?.color === "string" && allowed.has(concept.color) ? concept.color : null;
    row.childChoiceMode = cleanChildChoiceMode(concept?.child_choice_mode) ?? "flexible";
    // Plans point at the activity; only history and deliberate overrides
    // keep their own name (resolveItemDisplay).
    // Routine containers share one generic "routine" activity; their name
    // belongs to the saved routine, so they never take the activity label.
    const isContainer = Boolean((row as { is_routine?: boolean | null }).is_routine);
    const display = resolveItemDisplay(row, isContainer ? null : (concept ?? null));
    row.label = display.label;
    row.conceptVersion = display.version;
    row.isOlderVersion = display.isOlderVersion;
  }
}

function mapPlannedItemRowToQueueItem(row: PlannedItemRow, index: number): PlannerQueueItem {
  const concept = Array.isArray(row.activity_concepts)
    ? row.activity_concepts[0]
    : row.activity_concepts;
  const conceptKey = row.concept_key ?? concept?.concept_key ?? row.activity_concept_id ?? row.id;
  const defaultSymbol = LEGACY_CONCEPT_GLYPHS.find((s) => s.conceptId === conceptKey)?.glyph;
  return {
    id: row.id,
    plannedDayItemId: row.id,
    conceptId: conceptKey,
    label: row.label || concept?.label || "Aktivität",
    symbol: row.symbol ?? defaultSymbol ?? "□",
    status: row.completed_at
      ? "completed"
      : index === 0
        ? "active"
        : index === 1
          ? "next"
          : "later",
    position: row.position ?? index,
    daySegment: normalizeDaySegment(row.day_segment ?? undefined),
    startTime: normalizeTimeAnchor(row.start_time ?? undefined),
    endTime: normalizeTimeAnchor(row.end_time ?? undefined),
    minDurationSeconds: row.min_duration_seconds ?? undefined,
    estimatedDurationMinutes: row.estimated_duration_minutes ?? undefined,
    startTimeIsFixed: !!row.start_time_is_fixed,
    parentItemId: row.parent_item_id ?? null,
    isRoutine: !!row.is_routine,
    savedRoutineId: row.saved_routine_id ?? null,
    routineColor: row.routine_color ?? null,
    routineOrigin: readRoutineOrigin(row.metadata),
    conceptColor: row.conceptColor ?? null,
    childChoiceMode: row.childChoiceMode ?? "flexible",
    isLocked: !!row.is_locked,
    source: (row.source as PlannerQueueItem["source"]) ?? "manual",
    aiRationale: row.ai_rationale ?? undefined,
    completedAt: row.completed_at ?? null,
    vetoedAt: row.child_vetoed_at ?? null,
    updatedAt: row.updated_at,
    isOlderVersion: row.isOlderVersion ?? false,
  };
}

/**
 * Phase 8 — legacy `backfillPlannedDayFromLegacy` removed. Store A
 * (planner_items) is fully disconnected from the device snapshot resolver.
 * The iPad reads only `planned_days` + `planned_day_items` (Store B).
 */

export async function getDevicePlannerSnapshot(
  deviceToken?: string,
): Promise<PlannerCloudSnapshot> {
  if (!deviceToken) {
    return {
      familyId: "local",
      fetchedAt: new Date().toISOString(),
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      source: "local-fallback",
    };
  }

  const session = await findDeviceSession(deviceToken);
  if (!session) {
    // Phase 1 — Token was provided but is no longer valid. We MUST signal
    // this distinctly so the client can drop its cached token and prompt
    // for re-PIN. Returning "local-fallback" here caused the "29h stale"
    // bug: the client silently ignored the response and kept rendering
    // yesterday's IDB snapshot.
    return {
      familyId: "local",
      fetchedAt: new Date().toISOString(),
      plannerQueueToday: DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday,
      source: "expired-session",
    };
  }

  // Same look-ahead the parent live view uses — the child follows the parent.
  const today = await resolveFamilyLiveDayKey(session.family_id);
  const client = supabaseAdmin as any;

  const symbolsP = getDeviceActiveSymbols(session.family_id);
  const settingsP = client
    .from("family_settings")
    .select("kid_view_routine_display, night_mode_enabled, night_mode_type, wake_up_time")
    .eq("family_id", session.family_id)
    .eq("is_deleted", false)
    .maybeSingle();

  const { data: day } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", session.family_id)
    .eq("plan_date", today)
    .eq("is_deleted", false)
    .maybeSingle();

  // Phase 8 — Store A is fully deprecated. We no longer back-fill from
  // legacy `planner_items`; the iPad reads exclusively from `planned_days`
  // + `planned_day_items` (Store B). If no day exists yet, the snapshot
  // simply returns an empty queue and the user must create/apply a plan
  // via the unified Day Engine (applyTemplateHardOverwrite / aiFillGaps).

  let plannerQueueToday = DEFAULT_OFFLINE_SNAPSHOT.plannerQueueToday;
  if (day) {
    const { data: rows } = await client
      .from("planned_day_items")
      .select(
        "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, parent_item_id, is_routine, routine_color, source, is_locked, ai_rationale, completed_at, child_vetoed_at, energy_step_v2, metadata, updated_at",
      )
      .eq("planned_day_id", day.id)
      .eq("family_id", session.family_id)
      .eq("is_deleted", false)
      .order("position", { ascending: true });
    const itemRows = (rows ?? []) as PlannedItemRow[];
    await attachConceptColors(client, itemRows);
    plannerQueueToday = normalizeCloudQueue(
      itemRows.map((row, idx) => mapPlannedItemRowToQueueItem(row, idx)),
    );
  } else {
    // eslint-disable-next-line no-console
    console.warn("[DevicePlannerSnapshot] no planned_day found", {
      familyId: session.family_id,
      planDate: today,
    });
  }

  const [symbols, settingsResult] = await Promise.all([symbolsP, settingsP]);
  const settingsRow = settingsResult?.data as
    | {
        kid_view_routine_display?: "unpack" | "card";
        night_mode_enabled?: boolean;
        night_mode_type?: "amber-lava" | "sand-pendulum";
        wake_up_time?: string;
      }
    | null
    | undefined;
  const kidViewRoutineDisplay = settingsRow?.kid_view_routine_display ?? "unpack";
  const nightModeSettings = {
    id: "night-mode" as const,
    enabled: Boolean(settingsRow?.night_mode_enabled),
    enabledType: (settingsRow?.night_mode_type as "amber-lava" | "sand-pendulum") ?? "amber-lava",
    wakeUpTime: settingsRow?.wake_up_time ?? "06:30",
    updatedAt: new Date().toISOString(),
  };
  return {
    familyId: session.family_id,
    deviceId: session.device_id,
    fetchedAt: new Date().toISOString(),
    plannerQueueToday,
    activeSymbolSet: symbols.activeSymbolSet,
    activeSymbols: symbols.activeSymbols,
    kidViewRoutineDisplay,
    nightModeSettings,
    source: "cloud",
  };
}

export async function completeDevicePlannerItem(
  input: DeviceCompletionInput,
): Promise<DeviceCompletionResult> {
  const targetId = input.plannedDayItemId || input.plannerItemId;
  if (!input.deviceToken || !targetId) return { ok: false, error: "local-only" };

  const session = await findDeviceSession(input.deviceToken);
  if (!session) return { ok: false, error: "invalid-device-session" };

  const { data: existingEvent } = await supabaseAdmin
    .from("event_logs")
    .select("id")
    .eq("family_id", session.family_id)
    .contains("metadata", { client_mutation_id: input.mutationId })
    .maybeSingle();

  if (existingEvent) return { ok: true, replayed: true };

  const occurredAt = input.occurredAt || new Date().toISOString();
  const adminClient = supabaseAdmin as any;

  // 1) Try planned_day_items first (the new source of truth).
  let resolvedTable: "planned_day_items" | null = null;
  let resolvedId: string | null = null;
  let resolvedConceptId: string | null = null;
  let resolvedIsRoutine = false;
  // Tracks whether we had to resurrect a soft-deleted row because the admin
  // ran applyTemplateHardOverwrite while the iPad was offline. The completion
  // mutation is still the source of truth — the admin's overwrite can't know
  // about a tap that hadn't reached the cloud yet. See dayEngine.isSacredItem.
  let resurrectedSoftDeleted = false;

  if (isUuid(targetId)) {
    const { data: planned } = await adminClient
      .from("planned_day_items")
      .select("id, activity_concept_id, is_deleted, is_routine")
      .eq("id", targetId)
      .eq("family_id", session.family_id)
      .eq("is_deleted", false)
      .maybeSingle();
    if (planned) {
      resolvedTable = "planned_day_items";
      resolvedId = planned.id;
      resolvedConceptId = planned.activity_concept_id ?? null;
      resolvedIsRoutine = !!planned.is_routine;
    } else {
      // Resurrect-on-replay: ONLY when the row was soft-deleted by an
      // applyTemplateHardOverwrite that ran while this iPad was offline. In
      // that case the child's completion event is older than the admin's
      // overwrite intent and the kid's tap wins. For `admin_remove` (admin
      // explicitly cancelled the activity) and `rollover_sweep` (day-rollover
      // cleanup), the delete intent is newer than the offline tap — DO NOT
      // resurrect. Belt-and-braces: also require occurredAt < updated_at so
      // a very-stale replay can never reanimate even a template tombstone.
      const { data: tombstoned } = await adminClient
        .from("planned_day_items")
        .select("id, activity_concept_id, is_deleted, deletion_reason, updated_at, is_routine")
        .eq("id", targetId)
        .eq("family_id", session.family_id)
        .maybeSingle();
      if (
        tombstoned &&
        tombstoned.is_deleted &&
        tombstoned.deletion_reason === "template_overwrite" &&
        (!tombstoned.updated_at || occurredAt < tombstoned.updated_at)
      ) {
        resolvedTable = "planned_day_items";
        resolvedId = tombstoned.id;
        resolvedConceptId = tombstoned.activity_concept_id ?? null;
        resolvedIsRoutine = !!tombstoned.is_routine;
        resurrectedSoftDeleted = true;
      }
    }
  }

  if (!resolvedTable || !resolvedId) {
    return { ok: false, error: "planner-item-not-found" };
  }

  if (input.eventType === "activity_completed") {
    // When resurrecting, also clear is_deleted and re-class as a manual
    // (sacred) item so any subsequent template overwrite preserves it.
    const updatePatch: Record<string, unknown> = { completed_at: occurredAt };
    if (resurrectedSoftDeleted) {
      updatePatch.is_deleted = false;
      updatePatch.deletion_reason = null;
      updatePatch.source = "manual";
    }
    const { error: updateError } = await adminClient
      .from("planned_day_items")
      .update(updatePatch)
      .eq("id", resolvedId)
      .eq("family_id", session.family_id);
    if (updateError) return { ok: false, error: "completion-update-failed" };

    if (resolvedIsRoutine) {
      // Bug 1 — Routine "Plate" UX on the iPad. Tapping the parent card in
      // the Kid View must cascade-complete every live child of the routine,
      // mirroring the admin chip's completeRoutineParent behavior.
      await adminClient
        .from("planned_day_items")
        .update({ completed_at: occurredAt })
        .eq("parent_item_id", resolvedId)
        .eq("family_id", session.family_id)
        .eq("is_deleted", false)
        .is("completed_at", null);
    } else {
      // Auto-roll-up routine parent if all live siblings now complete.
      await maybeRollupRoutineParent(resolvedId, session.family_id, session.device_id, occurredAt);
    }
  }

  const { error: eventError } = await supabaseAdmin.from("event_logs").insert({
    family_id: session.family_id,
    device_id: session.device_id,
    planner_item_id: null,
    activity_concept_id: resolvedConceptId,
    event_type: input.eventType,
    occurred_at: occurredAt,
    location: input.location ?? null,
    metadata: {
      client_mutation_id: input.mutationId,
      local_queue_item_id: input.localQueueItemId,
      concept_id: input.conceptId,
      label: input.label,
      position: input.position,
      planned_day_item_id: resolvedId,
      source_table: "planned_day_items",
      resurrected_soft_deleted: resurrectedSoftDeleted,
    },
  });

  if (eventError) return { ok: false, error: "event-log-create-failed" };
  return { ok: true };
}

export async function getAdminPlannerCloudState(accessToken: string) {
  // Read path — the public demo viewer is allowed here.
  const admin = await getVerifiedAdminFamily(accessToken);
  const [plannerSnapshot, templates] = await Promise.all([
    getAdminPlannerSnapshot(admin.familyId),
    getAdminRoutineTemplates(admin.familyId),
  ]);

  return {
    ok: true,
    familyId: admin.familyId,
    // Tier flags travel with the shell state so mounts outside the settings
    // page (wallet drawer, calendar affordance) stop hardcoding `false`.
    isFounder: admin.isFounder,
    isSuperAdmin: admin.isSuperAdmin,
    tier: admin.tier,
    // Shared workspace Google connection is founder-only until per-app-user
    // OAuth lands; the UI hides the calendar entry point when this is false.
    sharedCalendarAvailable: await familyMayUseSharedGoogle(admin.familyId),
    // The day the queue belongs to — the child surfaces render this, so a
    // parent look-ahead moves both screens together.
    liveDayKey: plannerSnapshot.liveDayKey,
    plannerQueueToday: plannerSnapshot.plannerQueueToday,
    plannedDayId: plannerSnapshot.plannedDayId ?? null,
    flowRevision: plannerSnapshot.flowRevision,

    routineTemplates: templates,
    audit: plannerSnapshot.audit,
  };
}

export async function replaceAdminPlannerQueue(accessToken: string, queue: PlannerQueueItem[]) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const normalizedQueue = queue.map((item, position) => ({
    id: item.id,
    conceptId: item.conceptId,
    label: item.label,
    symbol: item.symbol,
    position,
    status: position === 0 ? "active" : position === 1 ? "next" : "later",
    daySegment: normalizeDaySegment(item.daySegment),
    startTime: normalizeTimeAnchor(item.startTime),
    endTime: normalizeTimeAnchor(item.endTime),
    minDurationSeconds: item.minDurationSeconds ?? 0,
    updatedAt: item.updatedAt,
  }));

  const { error } = await supabaseAdmin.rpc("replace_today_planner_queue", {
    _family_id: admin.familyId,
    _items: normalizedQueue,
    _actor_user_id: admin.userId,
    _scheduled_for: elijaDayKey(),
  });
  if (error) throw new Error("planner-queue-replace-failed");

  await logPlannerAudit(admin.familyId, admin.userId, "planner_queue_replaced", {
    source: "command_center",
    item_count: normalizedQueue.length,
    scheduled_for: elijaDayKey(),
    segment_counts: normalizedQueue.reduce<Record<string, number>>((counts, item) => {
      counts[item.daySegment] = (counts[item.daySegment] ?? 0) + 1;
      return counts;
    }, {}),
  });

  return getAdminPlannerCloudState(accessToken);
}

export async function replaceAdminRoutineTemplates(
  accessToken: string,
  templates: RoutineTemplate[],
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { data: existingTemplates, error: existingError } = await supabaseAdmin
    .from("templates")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (existingError) throw new Error("templates-load-failed");

  const incomingIds = new Set(
    templates.map((template) => toStableTemplateId(admin.familyId, template.id)),
  );
  const existingIds = (existingTemplates ?? []).map((template) => template.id);
  const retiredIds = existingIds.filter((templateId) => !incomingIds.has(templateId));

  // Safety net: refuse to retire EVERY existing template in a single call.
  // That always indicates stale client state (the offline IDB snapshot
  // hadn't received the latest realtime echo yet), and was the silent root
  // cause of templates "vanishing" after a Save-as-Template round-trip:
  // the new template was saved correctly, but every other template was
  // retired because the client posted a list that was missing them.
  // Genuine bulk-deletion still works via the per-template UI (one save
  // call per removed template, each with retiredIds.length === 1).
  const wouldRetireEverything = existingIds.length > 0 && retiredIds.length === existingIds.length;
  const safeRetiredIds = wouldRetireEverything ? [] : retiredIds;
  if (wouldRetireEverything) {
    console.warn(
      "[replaceAdminRoutineTemplates] refusing to retire ALL templates in one call — likely stale client state",
      { familyId: admin.familyId, existing: existingIds.length, incoming: incomingIds.size },
    );
  }

  if (safeRetiredIds.length) {
    await supabaseAdmin
      .from("templates")
      .update({ is_deleted: true, updated_by: admin.userId })
      .in("id", safeRetiredIds)
      .eq("family_id", admin.familyId);
    await supabaseAdmin
      .from("template_items")
      .update({ is_deleted: true, updated_by: admin.userId })
      .in("template_id", safeRetiredIds)
      .eq("family_id", admin.familyId);
  }

  for (const template of templates) {
    // Skip empty templates from the incoming batch instead of soft-deleting
    // their parent rows (the previous behaviour). Empty templates are almost
    // always a transient UI state, not a deletion intent.
    if (!template.items?.length) {
      console.warn("[replaceAdminRoutineTemplates] skipping empty incoming template", {
        templateId: template.id,
        label: template.label,
      });
      continue;
    }
    await upsertTemplate(admin.familyId, admin.userId, template);
  }

  return getAdminPlannerCloudState(accessToken);
}

/**
 * Upsert a single template without touching siblings. This is what
 * /admin/live's "Save as Template" calls — it cannot accidentally retire
 * other templates because it never inspects the rest of the table.
 */
export async function upsertSingleAdminTemplate(accessToken: string, template: RoutineTemplate) {
  const admin = await getVerifiedAdminFamily(accessToken);
  if (!template.items?.length) {
    throw new Error("template-items-empty: refusing to save a template with no items");
  }
  await upsertTemplate(admin.familyId, admin.userId, template);
  return getAdminPlannerCloudState(accessToken);
}

/* =================================================================
 * Phase 7 — "Google Doc" planned_day_items mutations
 * Direct, atomic edits against planned_day_items. AI items that get
 * touched flip to source="manual" + is_locked=true (the AI will skip
 * them on the next regeneration). When planDate === today the result
 * is mirrored into planner_items so Elija's iPad sees it instantly.
 * ================================================================= */

// Server-side "today" honors the same 03:00 rollover that the client uses,
// so writes between 00:00–02:59 still mirror to "yesterday's" iPad queue.
const todayIso = () => getElijaTodayIso();

async function ensurePlannedDayId(
  familyId: string,
  userId: string,
  planDate: string,
): Promise<{ id: string; isLocked: boolean }> {
  const client = supabaseAdmin as any;
  const { data: existing } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", familyId)
    .eq("plan_date", planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existing) return { id: existing.id as string, isLocked: !!existing.is_locked };
  const { data: inserted, error } = await client
    .from("planned_days")
    .insert({
      family_id: familyId,
      plan_date: planDate,
      status: "draft",
      source: "manual",
      created_by: userId,
      updated_by: userId,
    })
    .select("id, is_locked")
    .single();
  if (error || !inserted) throw new Error(`planned-day-create-failed:${error?.message}`);
  return { id: inserted.id as string, isLocked: !!inserted.is_locked };
}

export async function fetchPlannedItem(itemId: string, familyId: string) {
  const client = supabaseAdmin as any;
  // Bug 1 fix (Phase 2 post-release): the previous implementation embedded
  // `planned_days(...)` in the select. For template-owned rows
  // (planned_day_id IS NULL) PostgREST returned `data: null` via
  // `.maybeSingle()`, which made removePlannedItem hit its `if (!existing)`
  // early-return and silently no-op. Split the lookup so template rows
  // resolve without any relationship join.
  const { data: item } = await client
    .from("planned_day_items")
    .select(
      "id, planned_day_id, template_id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, source, is_locked, parent_item_id, is_routine, metadata",
    )
    .eq("id", itemId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!item) return null;
  let plannedDay: { plan_date: string; family_id: string; is_locked: boolean } | null = null;
  if (item.planned_day_id) {
    const { data: day } = await client
      .from("planned_days")
      .select("plan_date, family_id, is_locked")
      .eq("id", item.planned_day_id)
      .maybeSingle();
    plannedDay = (day ?? null) as typeof plannedDay;
  }
  return { ...item, planned_days: plannedDay } as Record<string, any> & {
    planned_days: { plan_date: string; family_id: string; is_locked: boolean } | null;
  };
}

/**
 * Phase 2 (Store B consolidation) — system-level insert helper for cron jobs,
 * biometric alarms, and any other background writer that previously hit
 * `planner_items` directly. Bypasses the admin/session token check (these
 * paths have no user session) and writes into `planned_day_items` with the
 * same shape the admin/AI surface uses. The iPad and admin both read
 * Store B directly, so no mirror step is needed.
 *
 * Idempotency: pass `idempotencyMetadata` (a {key:value} pair) and the
 * helper checks for an existing non-deleted sibling on the same planned_day
 * whose metadata contains that pair before inserting.
 *
 * Position: when `insertAtTop=true` the helper shifts all top-level rows
 * down by 1 and inserts at position 0 (used for the biometric "calming
 * inject"). Otherwise it appends at the end of top-level siblings (or at
 * the given `insertAtPosition`, which shifts later siblings down).
 */
export async function appendSystemPlannedItem(input: {
  familyId: string;
  planDate: string;
  activityConceptId: string;
  conceptKey?: string | null;
  label: string;
  symbol?: string;
  daySegment?: string;
  startTime?: string | null;
  minDurationSeconds?: number;
  estimatedDurationMinutes?: number | null;
  insertAtTop?: boolean;
  insertAtPosition?: number | null;
  parentItemId?: string | null;
  source?: "ai" | "manual" | "template" | "calendar";
  isLocked?: boolean;
  aiRationale?: string | null;
  metadata?: Record<string, unknown>;
  idempotencyMetadata?: { key: string; value: string } | null;
  setActiveStatus?: boolean; // unused — Store B has no status column
}): Promise<{ ok: boolean; itemId?: string; reason?: string }> {
  void input.setActiveStatus;

  // Phase 2 race fix — the entire find-or-create planned_day, idempotency
  // probe, position shift, and INSERT are wrapped in a single SECURITY
  // DEFINER RPC (`system_append_planned_day_item`) that takes a
  // per-(family, date) advisory xact lock at the top. This is the only
  // way to serialize concurrent cron writers across separate HTTP
  // requests — a JS-side mutex won't help because each Worker invocation
  // is a fresh process.
  const { data: rpcData, error: rpcError } = await (supabaseAdmin as any).rpc(
    "system_append_planned_day_item",
    {
      _family_id: input.familyId,
      _plan_date: input.planDate,
      _activity_concept_id: input.activityConceptId,
      _concept_key: input.conceptKey ?? null,
      _label: input.label,
      _symbol: input.symbol ?? null,
      _day_segment: input.daySegment ?? null,
      _start_time: input.startTime ?? null,
      _min_duration_seconds: input.minDurationSeconds ?? 0,
      _estimated_duration_minutes:
        typeof input.estimatedDurationMinutes === "number" && input.estimatedDurationMinutes > 0
          ? Math.min(1440, Math.round(input.estimatedDurationMinutes))
          : null,
      _insert_at_top: !!input.insertAtTop,
      _insert_at_position:
        typeof input.insertAtPosition === "number" ? input.insertAtPosition : null,
      _parent_item_id: input.parentItemId ?? null,
      _source: input.source ?? "ai",
      _is_locked: input.isLocked ?? false,
      _ai_rationale: input.aiRationale ?? null,
      _metadata: input.metadata ?? {},
      _idempotency_key: input.idempotencyMetadata?.key ?? null,
      _idempotency_value: input.idempotencyMetadata?.value ?? null,
    },
  );

  if (rpcError) {
    return {
      ok: false,
      reason: `system-append-rpc-failed:${rpcError.message ?? "unknown"}`,
    };
  }

  const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  if (!row) {
    return { ok: false, reason: "system-append-rpc-empty" };
  }
  if (row.day_locked) {
    return { ok: false, reason: "planned-day-locked" };
  }
  if (row.already_exists) {
    return { ok: false, reason: "already-exists", itemId: row.item_id as string };
  }
  if (!row.item_id) {
    return { ok: false, reason: "system-append-no-row" };
  }

  return { ok: true, itemId: row.item_id as string };
}

/**
 * If the touched item came from the AI, flip it to manual + locked so
 * the regenerator never overwrites it again ("Take Control" semantics).
 */
function takeControlPatch(currentSource: string | null | undefined, currentLocked: boolean) {
  if (currentSource === "ai") {
    return { source: "manual", is_locked: true };
  }
  return {} as Record<string, never> & { source?: string; is_locked?: boolean };
}

export async function patchPlannedItem(
  accessToken: string,
  input: {
    plannedDayItemId: string;
    daySegment?: DaySegment;
    startTime?: string | null;
    endTime?: string | null;
    minDurationSeconds?: number;
    label?: string;
    symbol?: string;
    estimatedDurationMinutes?: number | null;
    startTimeIsFixed?: boolean;
    isRoutine?: boolean;
    routineColor?: string | null;
    parentItemId?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(input.plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");
  if (existing.planned_days?.is_locked) throw new Error("planned-day-locked");

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    ...takeControlPatch(existing.source, existing.is_locked),
  };
  if (input.daySegment !== undefined) patch.day_segment = normalizeDaySegment(input.daySegment);
  if (input.startTime !== undefined)
    patch.start_time = normalizeTimeAnchor(input.startTime ?? undefined) ?? null;
  if (input.endTime !== undefined)
    patch.end_time = normalizeTimeAnchor(input.endTime ?? undefined) ?? null;
  if (input.minDurationSeconds !== undefined) patch.min_duration_seconds = input.minDurationSeconds;
  const baseMeta = (
    existing.metadata && typeof existing.metadata === "object" ? existing.metadata : {}
  ) as Record<string, unknown>;
  const overridden: OverridableField[] = [];
  if (input.label !== undefined && input.label.trim()) {
    patch.label = input.label.trim();
    // Only a real rename counts as a deliberate override; re-sending the
    // shown name must not pin the row to a stale copy.
    if (patch.label !== (existing.label ?? "").trim()) overridden.push("label");
  }
  if (input.symbol !== undefined) overridden.push("symbol");
  if (input.estimatedDurationMinutes !== undefined) overridden.push("duration");
  if (input.symbol !== undefined || overridden.length) {
    // Deliberate parent edit → this day keeps its own value (PATCH merge).
    const meta = withOverrideFields(baseMeta, overridden);
    patch.metadata = input.symbol !== undefined ? { ...meta, symbol: input.symbol } : meta;
  }
  if (input.estimatedDurationMinutes !== undefined) {
    patch.estimated_duration_minutes =
      input.estimatedDurationMinutes && input.estimatedDurationMinutes > 0
        ? Math.round(input.estimatedDurationMinutes)
        : null;
  }
  if (input.startTimeIsFixed !== undefined) patch.start_time_is_fixed = !!input.startTimeIsFixed;
  if (input.isRoutine !== undefined) patch.is_routine = !!input.isRoutine;
  if (input.routineColor !== undefined) patch.routine_color = input.routineColor;
  if (input.parentItemId !== undefined) patch.parent_item_id = input.parentItemId;

  const { error } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .update(patch)
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`planned-item-patch-failed:${error.message}`);

  // Phase 12 — Routine child time inheritance.
  // If the row is a routine container and its start_time was just shifted,
  // shift all children by the same delta so the routine moves as a unit.
  // See `mem://design/replan-preserves-past` (past items still excluded
  // from re-anchoring upstream; this is purely a relative shift).
  if (
    (existing as any).is_routine &&
    input.startTime !== undefined &&
    (existing as any).start_time &&
    typeof patch.start_time === "string"
  ) {
    const oldStart = (existing as any).start_time as string;
    const newStart = patch.start_time as string;
    const deltaMin = timeStringToMinutes(newStart) - timeStringToMinutes(oldStart);
    if (deltaMin !== 0) {
      await shiftRoutineChildren(admin.familyId, input.plannedDayItemId, deltaMin);
    }
  }

  return { ok: true };
}

function timeStringToMinutes(t: string): number {
  // Accepts "HH:MM" or "HH:MM:SS"; returns minutes-of-day (0..1439).
  const [h = "0", m = "0"] = t.split(":");
  return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
}

function minutesToTimeString(mins: number): string {
  const wrapped = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
}

async function shiftRoutineChildren(
  familyId: string,
  parentId: string,
  deltaMinutes: number,
): Promise<void> {
  const client = supabaseAdmin as any;
  const { data: children } = await client
    .from("planned_day_items")
    .select("id, start_time, end_time")
    .eq("family_id", familyId)
    .eq("parent_item_id", parentId)
    .eq("is_deleted", false);
  const rows = (children ?? []) as Array<{
    id: string;
    start_time: string | null;
    end_time: string | null;
  }>;
  await Promise.all(
    rows.map((c) => {
      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (c.start_time)
        updates.start_time = minutesToTimeString(timeStringToMinutes(c.start_time) + deltaMinutes);
      if (c.end_time)
        updates.end_time = minutesToTimeString(timeStringToMinutes(c.end_time) + deltaMinutes);
      if (Object.keys(updates).length === 1) return Promise.resolve();
      return client
        .from("planned_day_items")
        .update(updates)
        .eq("id", c.id)
        .eq("family_id", familyId);
    }),
  );
}

/**
 * Phase 3 — Convert an existing item into a routine container, optionally
 * adopting a list of sibling items as its first children. Children must
 * belong to the same planned_day or template.
 */
export async function convertItemToRoutine(
  accessToken: string,
  input: {
    plannedDayItemId: string;
    routineColor?: string | null;
    childItemIds?: string[];
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(input.plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");

  const client = supabaseAdmin as any;
  const { error: routineErr } = await client
    .from("planned_day_items")
    .update({
      is_routine: true,
      routine_color: input.routineColor ?? "blue",
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (routineErr) throw new Error(`routine-convert-failed:${routineErr.message}`);

  if (input.childItemIds?.length) {
    await Promise.all(
      input.childItemIds
        .filter((id) => id !== input.plannedDayItemId)
        .map((id) =>
          client
            .from("planned_day_items")
            .update({
              parent_item_id: input.plannedDayItemId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", id)
            .eq("family_id", admin.familyId),
        ),
    );
  }

  return { ok: true };
}

/**
 * Position for a new row dropped at sibling index `insertAt`.
 *
 * Halfway between its neighbours (or 10 past the last one), so no existing row
 * has to be touched. `day_flow_normalize_order` turns it back into a clean
 * 0/10/20 sequence and bumps the day revision, which both views watch.
 */
export function insertPositionBetween(
  siblings: ReadonlyArray<{ position: number }>,
  insertAt: number,
): number {
  const sorted = siblings.map((s) => s.position).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  if (insertAt <= 0) return sorted[0]! - 10;
  if (insertAt >= sorted.length) return sorted[sorted.length - 1]! + 10;
  const before = sorted[insertAt - 1]!;
  const after = sorted[insertAt]!;
  return after - before > 1 ? Math.floor((before + after) / 2) : before + 1;
}

/**
 * Canonical order + revision bump in one statement (SECURITY DEFINER RPC).
 *
 * Every writer that changes the SEQUENCE of a day ends here, so the parent and
 * the kid view converge on the same numbering and both learn about the change
 * through `day_flow_events`.
 */
async function normalizeDayFlowOrder(
  familyId: string,
  actorUserId: string,
  plannedDayId: string,
  eventType: "item_added" | "reordered",
  itemId: string | null,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await (supabaseAdmin as any).rpc("day_flow_normalize_order", {
    p_family_id: familyId,
    p_planned_day_id: plannedDayId,
    p_actor_user_id: actorUserId,
    p_idempotency_key: randomUUID(),
    p_event_type: eventType,
    p_item_id: itemId,
    p_payload: payload,
    p_occurred_at: new Date().toISOString(),
  });
  if (error) console.error("[plannerSync] day_flow_normalize_order failed", error.message);
}

export async function reorderPlannedDay(
  accessToken: string,
  input: { planDate: string; orderedItemIds: string[] },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", admin.familyId)
    .eq("plan_date", input.planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day) throw new Error("planned-day-not-found");
  // Phase 2 Bug 4 — Admins must be able to reorder anytime, even when a timer
  // is running or a per-item lock is set. The planned_day-level lock no longer
  // blocks reorders; per-row `is_locked` is purely a kid-view completion
  // guard and is preserved by the update below.

  // Read current rows so we know which ones moved and which were AI.
  const { data: rows } = await client
    .from("planned_day_items")
    .select("id, position, source, is_locked")
    .eq("planned_day_id", day.id)
    .eq("is_deleted", false);
  const byId = new Map<string, any>((rows ?? []).map((r: any) => [r.id, r]));

  // Apply new positions; flip AI→manual on any item whose position changed.
  await Promise.all(
    input.orderedItemIds
      .filter((id) => byId.has(id))
      .map((id, position) => {
        const row = byId.get(id);
        const moved = row.position !== position;
        const update: Record<string, unknown> = {
          // Stride 10 leaves room between rows; day_flow_normalize_order
          // renumbers to a gap-free canonical order right after.
          position: position * 10,
          updated_at: new Date().toISOString(),
        };
        if (moved && row.source === "ai") {
          update.source = "manual";
          update.is_locked = true;
        }
        return client
          .from("planned_day_items")
          .update(update)
          .eq("id", id)
          .eq("family_id", admin.familyId);
      }),
  );

  await normalizeDayFlowOrder(admin.familyId, admin.userId, day.id, "reordered", null);

  return { ok: true };
}

/**
 * One move for every planner drag: moves a leaf (plain item or routine step)
 * to a spot and lets `moveWithRoutine` decide its routine membership. Closed
 * rows/routines are refused; an emptied routine shell is soft-deleted.
 */
export async function movePlannedItem(
  accessToken: string,
  input: { planDate: string; itemId: string; beforeItemId: string | null; afterItemId?: string | null },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: day } = await client
    .from("planned_days")
    .select("id, is_locked")
    .eq("family_id", admin.familyId)
    .eq("plan_date", input.planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!day) throw new Error("planned-day-not-found");
  if (day.is_locked) throw new Error("move-day-locked");
  const { data: rows } = await client
    .from("planned_day_items")
    .select("id, position, parent_item_id, is_routine, completed_at, child_vetoed_at, created_at")
    .eq("planned_day_id", day.id)
    .eq("is_deleted", false)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  const list = ((rows ?? []) as any[]).map((r) => ({
    id: r.id as string,
    parentId: (r.parent_item_id as string | null) ?? null,
    isRoutine: Boolean(r.is_routine),
    closed: Boolean(r.completed_at || r.child_vetoed_at),
    position: r.position as number,
  }));
  const ids = new Set(list.map((r) => r.id));
  // Steps whose container is gone are treated as plain rows.
  for (const r of list) if (r.parentId && !ids.has(r.parentId)) r.parentId = null;
  const result = moveWithRoutine(list, input.itemId, input.beforeItemId, input.afterItemId ?? null);
  if (result === "noop") return { ok: true, moved: false };
  if (typeof result === "string") throw new Error(`move-${result}`);
  const now = new Date().toISOString();
  const current = new Map(list.map((r) => [r.id, r]));
  const updates: Array<{ id: string; position: number; parent: string | null }> = [];
  result.topLevel.forEach((id, i) => updates.push({ id, position: i * 10, parent: null }));
  for (const [parent, kids] of Object.entries(result.childrenByParent)) {
    kids.forEach((id, i) => updates.push({ id, position: i * 10, parent }));
  }
  const changed = updates.filter((u) => {
    const r = current.get(u.id);
    return r && (r.position !== u.position || r.parentId !== u.parent || u.id === input.itemId);
  });
  const write = (id: string, position: number, parent: string | null) =>
    client
      .from("planned_day_items")
      .update({ position, parent_item_id: parent, updated_at: now })
      .eq("id", id)
      .eq("family_id", admin.familyId);
  const results = await Promise.all(changed.map((u) => write(u.id, u.position, u.parent)));
  if (results.some((r: any) => r?.error)) {
    // All or nothing: put every touched row back where it was.
    await Promise.all(
      changed.map((u) => {
        const r = current.get(u.id)!;
        return write(u.id, r.position, r.parentId);
      }),
    );
    throw new Error("move-save-failed");
  }
  if (result.emptiedParentId) {
    const removeShell = () =>
      client
        .from("planned_day_items")
        .update({ is_deleted: true, updated_at: now })
        .eq("id", result.emptiedParentId)
        .eq("family_id", admin.familyId);
    let { error } = await removeShell();
    if (error) ({ error } = await removeShell());
    if (error) {
      console.warn("[movePlannedItem] empty routine shell not removed, rolling back", error);
      await Promise.all(
        changed.map((u) => {
          const r = current.get(u.id)!;
          return write(u.id, r.position, r.parentId);
        }),
      );
      throw new Error("move-save-failed");
    }
  }
  await normalizeDayFlowOrder(admin.familyId, admin.userId, day.id, "reordered", input.itemId);
  return { ok: true, moved: true, newParentId: result.newParentId };
}

export async function addPlannedItem(
  accessToken: string,
  input: {
    planDate: string;
    conceptKey: string;
    label: string;
    symbol?: string;
    daySegment?: DaySegment;
    minDurationSeconds?: number;
    estimatedDurationMinutes?: number | null;
    insertAt?: number;
    /** Wins over `insertAt`: place directly before this sibling. */
    beforeItemId?: string | null;
    parentItemId?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const day = await ensurePlannedDayId(admin.familyId, admin.userId, input.planDate);
  if (day.isLocked) throw new Error("planned-day-locked");

  const conceptUuid = await ensureActivityConcept(admin.familyId, admin.userId, {
    conceptId: input.conceptKey,
    label: input.label,
    symbol: input.symbol ?? "□",
    minDurationSeconds: input.minDurationSeconds ?? 0,
  } as any);

  const client = supabaseAdmin as any;
  // Scope position math to siblings (children of the same parent OR top-level).
  const siblingFilter = input.parentItemId ?? null;
  const { data: rows } = await client
    .from("planned_day_items")
    .select("id, position, parent_item_id")
    .eq("planned_day_id", day.id)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const all = (rows ?? []) as Array<{
    id: string;
    position: number;
    parent_item_id: string | null;
  }>;
  const siblings = all.filter((r) => (r.parent_item_id ?? null) === siblingFilter);
  const insertAt = Math.max(0, Math.min(input.insertAt ?? siblings.length, siblings.length));
  // No sibling shifting: we drop the new row INTO the gap between its
  // neighbours and let day_flow_normalize_order renumber the day afterwards.
  // Shifting rows one by one was the source of duplicate positions whenever a
  // second write landed in between.
  const slotPosition =
    (input.beforeItemId ? positionBeforeItem(siblings, input.beforeItemId) : null) ??
    insertPositionBetween(siblings, insertAt);

  const { data: inserted, error } = await client
    .from("planned_day_items")
    .insert({
      planned_day_id: day.id,
      family_id: admin.familyId,
      position: slotPosition,
      day_segment: normalizeDaySegment(input.daySegment),
      activity_concept_id: conceptUuid,
      concept_key: input.conceptKey,
      label: input.label,
      symbol: input.symbol ?? "□",
      min_duration_seconds: input.minDurationSeconds ?? 0,
      estimated_duration_minutes:
        typeof input.estimatedDurationMinutes === "number" && input.estimatedDurationMinutes > 0
          ? Math.min(1440, Math.round(input.estimatedDurationMinutes))
          : null,
      source: "manual",
      is_locked: false,
      parent_item_id: input.parentItemId ?? null,
    })
    .select("id")
    .single();
  if (error || !inserted) throw new Error(`planned-item-insert-failed:${error?.message}`);

  await normalizeDayFlowOrder(
    admin.familyId,
    admin.userId,
    day.id,
    "item_added",
    inserted.id as string,
    { label: input.label },
  );

  return { ok: true, plannedDayItemId: inserted.id as string };
}

/** Internal control-flow marker: "do not stamp suppression for this delete". */
class SkipSuppression extends Error {}

export async function removePlannedItem(
  accessToken: string,
  plannedDayItemId: string,
  options: {
    /** Written into `deletion_reason`; defaults to the admin action. */
    reason?: string;
    /**
     * Child vetoes are a *momentary* "not now", not "never again". Skipping the
     * ghost-delete suppression keeps the concept available on future days.
     */
    skipSuppression?: boolean;
  } = {},
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(plannedDayItemId, admin.familyId);
  if (!existing) return { ok: true };
  if (existing.planned_days?.is_locked) throw new Error("planned-day-locked");

  // Live-day bookkeeping is one database command: item, routine children,
  // immutable event and revision either commit together or not at all.
  const planDate = existing.planned_days?.plan_date ?? null;
  if (planDate === elijaDayKey() && !options.skipSuppression) {
    const mutationId = randomUUID();
    const { data, error } = await (supabaseAdmin as any).rpc("day_flow_apply_item_command", {
      p_family_id: admin.familyId,
      p_actor_user_id: admin.userId,
      p_item_id: plannedDayItemId,
      p_command: "parent_remove",
      p_idempotency_key: mutationId,
      p_occurred_at: new Date().toISOString(),
    });
    if (error) throw new Error(`planned-item-delete-failed:${error.message}`);
    return data ?? { ok: true };
  }

  const client = supabaseAdmin as any;
  const nowIso = new Date().toISOString();

  // Phase 5b — Ghost-delete defense.
  // If the removed item is a routine CHILD (has parent_item_id + concept_key),
  // stamp its concept_key into the parent's
  // `metadata.suppressed_child_concept_keys` array (idempotent merge). Any
  // subsequent backbone re-instantiation (template hard overwrite, push to
  // future) MUST consult this list and skip those children, otherwise the
  // backbone keeps resurrecting concepts the user explicitly deleted.
  try {
    if (options.skipSuppression) throw new SkipSuppression();
    const { data: childRow } = await client
      .from("planned_day_items")
      .select("parent_item_id, concept_key")
      .eq("id", plannedDayItemId)
      .eq("family_id", admin.familyId)
      .maybeSingle();
    const parentId = childRow?.parent_item_id ?? null;
    const conceptKey = (childRow?.concept_key ?? "").toString().trim();
    if (parentId && conceptKey) {
      const { data: parentRow } = await client
        .from("planned_day_items")
        .select("id, metadata")
        .eq("id", parentId)
        .eq("family_id", admin.familyId)
        .eq("is_deleted", false)
        .maybeSingle();
      if (parentRow) {
        const nextMeta = mergeSuppressedChildConceptKey(parentRow.metadata ?? null, conceptKey);
        await client
          .from("planned_day_items")
          .update({
            metadata: nextMeta,
            updated_at: nowIso,
          })
          .eq("id", parentRow.id)
          .eq("family_id", admin.familyId);
      }
    }
  } catch (err) {
    // Suppression-write is a best-effort hardening step; never block the
    // delete itself on it.
    if (!(err instanceof SkipSuppression)) {
      console.warn("[removePlannedItem] suppression-stamp failed", err);
    }
  }

  // Cascade soft-delete to any routine children so we never leave an orphan
  // pointing at a tombstoned parent_item_id.
  if ((existing as any).is_routine) {
    const { data: cascadeRows, error: cascadeError } = await client
      .from("planned_day_items")
      .update({
        is_deleted: true,
        deletion_reason: "cascade_parent",
        updated_at: nowIso,
      })
      .eq("parent_item_id", plannedDayItemId)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .select("id");
    if (cascadeError) throw new Error(`planned-item-cascade-delete-failed:${cascadeError.message}`);
    if (!Array.isArray(cascadeRows) || cascadeRows.length === 0) {
      throw new Error(`planned-item-cascade-delete-empty:${plannedDayItemId}`);
    }
  }

  const { data: deletedRows, error: deleteError } = await client
    .from("planned_day_items")
    .update({
      is_deleted: true,
      deletion_reason: options.reason ?? "admin_remove",
      updated_at: nowIso,
    })
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId)
    .select("id");
  if (deleteError) throw new Error(`planned-item-delete-failed:${deleteError.message}`);
  if (!Array.isArray(deletedRows) || deletedRows.length === 0) {
    throw new Error(`planned-item-delete-empty:${plannedDayItemId}`);
  }

  return { ok: true };
}

export async function togglePlannedItemLock(
  accessToken: string,
  plannedDayItemId: string,
  isLocked: boolean,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");

  const update: Record<string, unknown> = {
    is_locked: isLocked,
    updated_at: new Date().toISOString(),
  };
  if (isLocked && existing.source === "ai") update.source = "manual";

  const { error } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .update(update)
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`planned-item-lock-failed:${error.message}`);

  return { ok: true };
}

export async function completePlannedItem(
  accessToken: string,
  plannedDayItemId: string,
  idempotencyKey?: string,
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");

  if (existing.planned_days?.plan_date === elijaDayKey()) {
    const { data, error } = await (supabaseAdmin as any).rpc("day_flow_apply_item_command", {
      p_family_id: admin.familyId,
      p_actor_user_id: admin.userId,
      p_item_id: plannedDayItemId,
      p_command: "complete",
      p_idempotency_key: idempotencyKey ?? randomUUID(),
      p_occurred_at: new Date().toISOString(),
    });
    if (error) throw new Error(`planned-item-complete-failed:${error.message}`);
    await maybeRollupRoutineParent(
      plannedDayItemId,
      admin.familyId,
      admin.userId,
      new Date().toISOString(),
    );
    return data ?? { ok: true };
  }

  const nowIso = new Date().toISOString();
  const { error } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .update({
      completed_at: nowIso,
      completed_by: admin.userId,
      updated_at: nowIso,
    })
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`planned-item-complete-failed:${error.message}`);

  // Auto-roll-up: if this row had a routine parent and all live siblings are
  // now completed, mark the parent completed too. Idempotent.
  await maybeRollupRoutineParent(plannedDayItemId, admin.familyId, admin.userId, nowIso);

  return { ok: true };
}

/**
 * Feature 4 — Routine "Plate" UX. Marks a routine parent AND every live
 * (non-deleted, non-completed) child as completed in a single sweep. Used by
 * the inline ✓ chip on the routine row in the timeline.
 */
export async function completeRoutineParent(accessToken: string, plannedDayItemId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");
  if (existing.planned_days?.is_locked) throw new Error("planned-day-locked");

  const client = supabaseAdmin as any;
  const nowIso = new Date().toISOString();
  await client
    .from("planned_day_items")
    .update({ completed_at: nowIso, completed_by: admin.userId, updated_at: nowIso })
    .eq("parent_item_id", plannedDayItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .is("completed_at", null);
  const { error } = await client
    .from("planned_day_items")
    .update({ completed_at: nowIso, completed_by: admin.userId, updated_at: nowIso })
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`routine-parent-complete-failed:${error.message}`);

  return { ok: true };
}

/**
 * If `childId` belongs to a routine parent and ALL of that parent's live
 * children are now completed, mark the parent completed too.
 */
async function maybeRollupRoutineParent(
  childId: string,
  familyId: string,
  userId: string,
  nowIso: string,
): Promise<void> {
  const client = supabaseAdmin as any;
  const { data: child } = await client
    .from("planned_day_items")
    .select("parent_item_id")
    .eq("id", childId)
    .eq("family_id", familyId)
    .maybeSingle();
  const parentId = child?.parent_item_id ?? null;
  if (!parentId) return;
  const { data: parent } = await client
    .from("planned_day_items")
    .select("id, is_routine, completed_at, is_deleted")
    .eq("id", parentId)
    .eq("family_id", familyId)
    .maybeSingle();
  if (!parent || !parent.is_routine || parent.is_deleted || parent.completed_at) return;
  const { data: siblings } = await client
    .from("planned_day_items")
    .select("id, completed_at, is_deleted")
    .eq("parent_item_id", parentId)
    .eq("family_id", familyId);
  const live = (siblings ?? []).filter((s: any) => !s.is_deleted);
  if (live.length === 0) return;
  if (!live.every((s: any) => !!s.completed_at)) return;
  await client
    .from("planned_day_items")
    .update({ completed_at: nowIso, completed_by: userId, updated_at: nowIso })
    .eq("id", parentId)
    .eq("family_id", familyId)
    .is("completed_at", null);
}

export async function undoCompletePlannedItem(accessToken: string, plannedDayItemId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const existing = await fetchPlannedItem(plannedDayItemId, admin.familyId);
  if (!existing) throw new Error("planned-item-not-found");

  if (existing.planned_days?.plan_date === elijaDayKey()) {
    const { data, error } = await (supabaseAdmin as any).rpc("day_flow_apply_item_command", {
      p_family_id: admin.familyId,
      p_actor_user_id: admin.userId,
      p_item_id: plannedDayItemId,
      p_command: "undo_complete",
      p_idempotency_key: randomUUID(),
      p_occurred_at: new Date().toISOString(),
    });
    if (error) throw new Error(`planned-item-undo-complete-failed:${error.message}`);
    await reopenRoutineParent(admin.familyId, existing.parent_item_id);
    return data ?? { ok: true };
  }

  const { error } = await (supabaseAdmin as any)
    .from("planned_day_items")
    .update({
      completed_at: null,
      completed_by: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", plannedDayItemId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`planned-item-undo-complete-failed:${error.message}`);
  await reopenRoutineParent(admin.familyId, existing.parent_item_id);

  return { ok: true };
}

/** A reopened step reopens its routine container too (mirrors kid_streak_resolve). */
async function reopenRoutineParent(familyId: string, parentId: string | null | undefined) {
  if (!parentId) return;
  await (supabaseAdmin as any)
    .from("planned_day_items")
    .update({ completed_at: null, completed_by: null, updated_at: new Date().toISOString() })
    .eq("id", parentId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .not("completed_at", "is", null);
}
/**
 * Day-rollover cleanup. For a given family, soft-deletes any uncompleted,
 * unlocked planned_day_items on dates strictly before the cutoff. Locked
 * items and items already completed are preserved (history). Logs a single
 * `family_events` row of type `day_rollover_skip` per family per run.
 */
export async function rolloverStalePlannedItems(
  familyId: string,
  cutoffDate: string,
): Promise<{ swept: number }> {
  const client = supabaseAdmin as any;
  const { data, error } = await client.rpc("rollover_stale_planned_items", {
    p_family_id: familyId,
    p_cutoff_date: cutoffDate,
  });
  if (error) throw new Error(`rollover-stale-items-failed:${error.message}`);
  return { swept: typeof data === "number" ? data : Number(data ?? 0) };
}

/* ============================================================
 * Phase 4 — Day Template (unified) server fns.
 * Templates own planned_day_items via `template_id` (XOR with
 * planned_day_id). These helpers mirror the planned_day mutations
 * but scope to a template + skip live-mirroring.
 * ============================================================ */

export type DayType = "standard" | "holiday_home" | "holiday_trip" | "holiday_transit";

export const DAY_TYPES: DayType[] = ["standard", "holiday_home", "holiday_trip", "holiday_transit"];

function normalizeDayType(v: unknown): DayType {
  return DAY_TYPES.includes(v as DayType) ? (v as DayType) : "standard";
}

export type DayTemplateMeta = {
  id: string;
  name: string;
  description: string | null;
  defaultWeekdays: string;
  dayType: DayType;
  /** @deprecated use dayType */
  appliesOnVacation: boolean;
  isActive: boolean;
  /** Learned by the bear from a lived day (`metadata.learned`). */
  learnedFrom?: string | null;
};

export async function listDayTemplatesV2(accessToken: string): Promise<DayTemplateMeta[]> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("day_templates")
    .select("id, name, description, default_weekdays, applies_on_vacation, day_type, is_active, metadata")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("name", { ascending: true });
  return ((data ?? []) as any[]).map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description ?? null,
    defaultWeekdays: t.default_weekdays ?? "",
    dayType: normalizeDayType(t.day_type),
    appliesOnVacation: !!t.applies_on_vacation,
    isActive: !!t.is_active,
    learnedFrom: t.metadata?.learned ? (typeof t.metadata.learned.from_date === "string" ? t.metadata.learned.from_date : "") : null,
  }));
}

export async function createDayTemplateV2(
  accessToken: string,
  input: { name: string },
): Promise<DayTemplateMeta> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data, error } = await client
    .from("day_templates")
    .insert({
      family_id: admin.familyId,
      name: input.name.trim().slice(0, 80) || "Standard Day",
      default_weekdays: "",
      day_type: "standard",
      is_active: true,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id, name, description, default_weekdays, applies_on_vacation, day_type, is_active")
    .single();
  if (error || !data) throw new Error(`day-template-create-failed:${error?.message}`);
  return {
    id: data.id,
    name: data.name,
    description: data.description ?? null,
    defaultWeekdays: data.default_weekdays ?? "",
    dayType: normalizeDayType(data.day_type),
    appliesOnVacation: !!data.applies_on_vacation,
    isActive: !!data.is_active,
  };
}

export async function deleteDayTemplateV2(accessToken: string, templateId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const { error } = await (supabaseAdmin as any)
    .from("day_templates")
    .update({ is_deleted: true, updated_by: admin.userId })
    .eq("id", templateId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`day-template-delete-failed:${error.message}`);
  return { ok: true };
}

export async function updateDayTemplateMeta(
  accessToken: string,
  input: {
    templateId: string;
    name?: string;
    defaultWeekdays?: string;
    appliesOnVacation?: boolean;
    dayType?: DayType;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const patch: Record<string, unknown> = { updated_by: admin.userId };
  if (input.name !== undefined) patch.name = input.name.trim().slice(0, 80) || "Standard Day";
  if (input.defaultWeekdays !== undefined)
    patch.default_weekdays = input.defaultWeekdays.trim().toLowerCase();
  if (input.appliesOnVacation !== undefined) patch.applies_on_vacation = !!input.appliesOnVacation;
  if (input.dayType !== undefined) patch.day_type = normalizeDayType(input.dayType);
  const { error } = await (supabaseAdmin as any)
    .from("day_templates")
    .update(patch)
    .eq("id", input.templateId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`day-template-update-failed:${error.message}`);
  return { ok: true };
}

/**
 * Duplicate a day template + all its planned_day_items (including nested children).
 * Returns the new template id.
 */
export async function duplicateDayTemplateV2(
  accessToken: string,
  input: { templateId: string },
): Promise<{ id: string }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: src, error: srcErr } = await client
    .from("day_templates")
    .select("name, description, default_weekdays, day_type, applies_on_vacation")
    .eq("id", input.templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .single();
  if (srcErr || !src) throw new Error(`duplicate-source-not-found:${srcErr?.message}`);

  const { data: created, error: insErr } = await client
    .from("day_templates")
    .insert({
      family_id: admin.familyId,
      name: `Copy of ${src.name}`.slice(0, 80),
      description: src.description ?? null,
      default_weekdays: src.default_weekdays ?? "",
      day_type: src.day_type ?? "standard",
      applies_on_vacation: !!src.applies_on_vacation,
      is_active: true,
      created_by: admin.userId,
      updated_by: admin.userId,
    })
    .select("id")
    .single();
  if (insErr || !created) throw new Error(`duplicate-insert-failed:${insErr?.message}`);

  const newId = created.id as string;
  const { data: items } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, parent_item_id, is_routine, routine_color, source, is_locked, ai_rationale, energy_delta",
    )
    .eq("template_id", input.templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });

  const rows = (items ?? []) as any[];
  if (rows.length === 0) return { id: newId };

  // Two-pass: insert parents first, build old→new id map, then children.
  const parents = rows.filter((r) => !r.parent_item_id);
  const children = rows.filter((r) => r.parent_item_id);
  const idMap = new Map<string, string>();

  for (const p of parents) {
    const { data: ins, error } = await client
      .from("planned_day_items")
      .insert({
        template_id: newId,
        family_id: admin.familyId,
        position: p.position,
        day_segment: p.day_segment,
        start_time: p.start_time,
        end_time: p.end_time,
        activity_concept_id: p.activity_concept_id,
        concept_key: p.concept_key,
        label: p.label,
        symbol: p.symbol,
        min_duration_seconds: p.min_duration_seconds ?? 0,
        estimated_duration_minutes: p.estimated_duration_minutes,
        start_time_is_fixed: !!p.start_time_is_fixed,
        is_routine: !!p.is_routine,
        routine_color: p.routine_color,
        source: p.source ?? "template",
        is_locked: !!p.is_locked,
        ai_rationale: p.ai_rationale,
        energy_delta: p.energy_delta ?? null,
      })
      .select("id")
      .single();
    if (error || !ins) throw new Error(`duplicate-item-failed:${error?.message}`);
    idMap.set(p.id, ins.id as string);
  }
  for (const c of children) {
    const newParent = c.parent_item_id ? idMap.get(c.parent_item_id) : null;
    const { error } = await client.from("planned_day_items").insert({
      template_id: newId,
      family_id: admin.familyId,
      position: c.position,
      day_segment: c.day_segment,
      start_time: c.start_time,
      end_time: c.end_time,
      activity_concept_id: c.activity_concept_id,
      concept_key: c.concept_key,
      label: c.label,
      symbol: c.symbol,
      min_duration_seconds: c.min_duration_seconds ?? 0,
      estimated_duration_minutes: c.estimated_duration_minutes,
      start_time_is_fixed: !!c.start_time_is_fixed,
      parent_item_id: newParent,
      is_routine: !!c.is_routine,
      routine_color: c.routine_color,
      source: c.source ?? "template",
      is_locked: !!c.is_locked,
      ai_rationale: c.ai_rationale,
      energy_delta: c.energy_delta ?? null,
    });
    if (error) throw new Error(`duplicate-child-failed:${error.message}`);
  }

  return { id: newId };
}

/**
 * Merge-push a template into all future planned days currently using it.
 * Preserves manual/ai/calendar items and completed items; replaces the
 * template backbone in place.
 */
export async function pushTemplateToFutureDays(
  accessToken: string,
  input: { templateId: string; fromDate?: string },
): Promise<{ updatedDays: number; skippedLocked: number }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  // "From today" means the Elija day (03:00 Berlin rollover); the calendar
  // date would have swept the still-running evening between 00:00 and 03:00.
  const fromDate = input.fromDate ?? elijaDayKey();

  const { data: tmplItems } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, is_routine, routine_color, parent_item_id, is_locked, energy_delta",
    )
    .eq("template_id", input.templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const backbone = (tmplItems ?? []) as any[];

  const { data: days } = await client
    .from("planned_days")
    .select("id, plan_date, is_locked")
    .eq("template_id", input.templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .gte("plan_date", fromDate);
  const targetDays = (days ?? []) as Array<{ id: string; plan_date: string; is_locked: boolean }>;

  let updated = 0;
  let skipped = 0;
  for (const d of targetDays) {
    if (d.is_locked) {
      skipped++;
      continue;
    }
    // 1. Load existing items (include metadata for Phase 5b suppression snapshot)
    const { data: existing } = await client
      .from("planned_day_items")
      .select(
        "id, position, source, completed_at, concept_key, parent_item_id, is_routine, is_deleted, metadata",
      )
      .eq("planned_day_id", d.id)
      .eq("is_deleted", false)
      .order("position", { ascending: true });
    const rows = (existing ?? []) as any[];

    // 1b. Phase 5b — snapshot child-suppression tombstones BEFORE removing
    //     the old template backbone. Keyed by parent concept_key so they
    //     survive into the freshly re-inserted parents.
    const suppressionMap = collectSuppressionMapByParentConceptKey(
      rows.map((r) => ({
        concept_key: r.concept_key ?? null,
        metadata: (r.metadata ?? null) as Record<string, unknown> | null,
        is_routine: r.is_routine ?? null,
        parent_item_id: r.parent_item_id ?? null,
      })),
    );

    // 2. Snapshot non-template + completed (preserve)
    const preserved = rows.filter((r) => r.source !== "template" || r.completed_at != null);
    const oldTemplateRows = rows.filter((r) => r.source === "template" && r.completed_at == null);

    // 3. Soft-delete old template backbone (non-completed)
    if (oldTemplateRows.length > 0) {
      await client
        .from("planned_day_items")
        .update({ is_deleted: true, updated_at: new Date().toISOString() })
        .in(
          "id",
          oldTemplateRows.map((r) => r.id),
        );
    }

    // 4. Insert new backbone — parents first, then children with id-remap.
    //    backbone rows include their original template-scoped id so we can
    //    map old parent → newly inserted planned_day_item id for children.
    const parents = backbone.filter((b) => !b.parent_item_id);
    const children = backbone.filter((b) => b.parent_item_id);
    const tmplIdMap = new Map<string, string>(); // old backbone id → new pdi id
    const tmplIdToParentConceptKey = new Map<string, string>();

    let pos = 0;
    for (const p of parents) {
      const parentConceptKey: string | null = p.concept_key ?? null;
      const suppressedList = parentConceptKey ? (suppressionMap.get(parentConceptKey) ?? []) : [];
      const parentMetadata =
        suppressedList.length > 0 ? { suppressed_child_concept_keys: suppressedList } : null;
      const { data: ins, error } = await client
        .from("planned_day_items")
        .insert({
          planned_day_id: d.id,
          family_id: admin.familyId,
          position: pos++,
          day_segment: p.day_segment,
          start_time: p.start_time,
          end_time: p.end_time,
          activity_concept_id: p.activity_concept_id,
          concept_key: parentConceptKey,
          label: p.label,
          symbol: p.symbol,
          min_duration_seconds: p.min_duration_seconds ?? 0,
          estimated_duration_minutes: p.estimated_duration_minutes,
          start_time_is_fixed: !!p.start_time_is_fixed,
          is_routine: !!p.is_routine,
          routine_color: p.routine_color,
          source: "template",
          is_locked: !!p.is_locked,
          energy_delta: p.energy_delta ?? null,
          metadata: parentMetadata,
        })
        .select("id")
        .single();
      if (error || !ins) continue;
      tmplIdMap.set(p.id, ins.id as string);
      if (parentConceptKey) tmplIdToParentConceptKey.set(p.id, parentConceptKey);
    }
    for (const c of children) {
      const newParent = c.parent_item_id ? (tmplIdMap.get(c.parent_item_id) ?? null) : null;
      const parentConceptKey = c.parent_item_id
        ? (tmplIdToParentConceptKey.get(c.parent_item_id) ?? null)
        : null;
      const childConceptKey: string | null = c.concept_key ?? null;
      // Phase 5b — skip children the user tombstoned on this parent.
      if (isChildConceptSuppressed(parentConceptKey, childConceptKey, suppressionMap)) {
        continue;
      }
      await client.from("planned_day_items").insert({
        planned_day_id: d.id,
        family_id: admin.familyId,
        position: pos++,
        day_segment: c.day_segment,
        start_time: c.start_time,
        end_time: c.end_time,
        activity_concept_id: c.activity_concept_id,
        concept_key: childConceptKey,
        label: c.label,
        symbol: c.symbol,
        min_duration_seconds: c.min_duration_seconds ?? 0,
        estimated_duration_minutes: c.estimated_duration_minutes,
        start_time_is_fixed: !!c.start_time_is_fixed,
        parent_item_id: newParent,
        is_routine: !!c.is_routine,
        routine_color: c.routine_color,
        source: "template",
        is_locked: !!c.is_locked,
        energy_delta: c.energy_delta ?? null,
      });
    }

    // 5. Re-pack preserved items after backbone (keep relative order)
    preserved.sort((a, b) => a.position - b.position);
    for (const r of preserved) {
      await client
        .from("planned_day_items")
        .update({ position: pos++ })
        .eq("id", r.id)
        .eq("family_id", admin.familyId);
    }
    const { error: flattenError } = await client.rpc("flatten_day_routines", { p_family_id: admin.familyId, p_day_id: d.id });
    if (flattenError) throw new Error(`template-push-flatten-failed:${flattenError.message}`);
    await normalizeDayFlowOrder(admin.familyId, admin.userId, d.id, "reordered", null);
    updated++;
  }

  return { updatedDays: updated, skippedLocked: skipped };
}

/**
 * Set planned_days.day_type for a given date (creates the row if missing).
 *
 * `source` defaults to `"manual"` because every UI call comes from a person
 * clicking the DayTypePicker — and a manual click must never be overwritten
 * by the auto-tag pass of the rolling-horizon cron. The cron itself passes
 * `source: "auto"` directly via the resolver, NOT through this fn.
 */
export async function setPlannedDayType(
  accessToken: string,
  input: { planDate: string; dayType: DayType; source?: "manual" | "auto" },
): Promise<{ ok: true; dayTypeSource: "manual" | "auto" }> {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const dayType = normalizeDayType(input.dayType);
  const source: "manual" | "auto" = input.source ?? "manual";
  const { data: existing } = await client
    .from("planned_days")
    .select("id")
    .eq("family_id", admin.familyId)
    .eq("plan_date", input.planDate)
    .eq("is_deleted", false)
    .maybeSingle();
  if (existing?.id) {
    const { error } = await client
      .from("planned_days")
      .update({
        day_type: dayType,
        day_type_source: source,
        updated_by: admin.userId,
      })
      .eq("id", existing.id)
      .eq("family_id", admin.familyId);
    if (error) throw new Error(`planned-day-type-update-failed:${error.message}`);
  } else {
    const { error } = await client.from("planned_days").insert({
      family_id: admin.familyId,
      plan_date: input.planDate,
      day_type: dayType,
      day_type_source: source,
      status: "draft",
      source: "manual",
      created_by: admin.userId,
      updated_by: admin.userId,
    });
    if (error) throw new Error(`planned-day-type-insert-failed:${error.message}`);
  }
  return { ok: true, dayTypeSource: source };
}

export async function getDayTemplateItems(accessToken: string, templateId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: tpl } = await client
    .from("day_templates")
    .select("id, name, default_weekdays, applies_on_vacation, is_active")
    .eq("id", templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!tpl) return null;
  const { data: items } = await client
    .from("planned_day_items")
    .select(
      "id, position, day_segment, start_time, end_time, activity_concept_id, concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes, start_time_is_fixed, parent_item_id, is_routine, saved_routine_id, routine_color, source, is_locked, ai_rationale, completed_at",
    )
    .eq("template_id", templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  return { template: tpl, items: items ?? [] };
}

export async function addDayTemplateItem(
  accessToken: string,
  input: {
    templateId: string;
    conceptKey: string;
    label: string;
    symbol?: string;
    daySegment?: DaySegment;
    minDurationSeconds?: number;
    estimatedDurationMinutes?: number | null;
    insertAt?: number;
    parentItemId?: string | null;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const conceptUuid = await ensureActivityConcept(admin.familyId, admin.userId, {
    conceptId: input.conceptKey,
    label: input.label,
    symbol: input.symbol ?? "□",
    minDurationSeconds: input.minDurationSeconds ?? 0,
  } as any);

  const client = supabaseAdmin as any;
  const siblingFilter = input.parentItemId ?? null;
  const { data: rows } = await client
    .from("planned_day_items")
    .select("id, position, parent_item_id")
    .eq("template_id", input.templateId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const all = (rows ?? []) as Array<{
    id: string;
    position: number;
    parent_item_id: string | null;
  }>;
  const siblings = all.filter((r) => (r.parent_item_id ?? null) === siblingFilter);
  const insertAt = Math.max(0, Math.min(input.insertAt ?? siblings.length, siblings.length));

  await Promise.all(
    siblings
      .filter((r) => r.position >= insertAt)
      .sort((a, b) => b.position - a.position)
      .map((r) =>
        client
          .from("planned_day_items")
          .update({ position: r.position + 1 })
          .eq("id", r.id)
          .eq("family_id", admin.familyId),
      ),
  );

  const { data: inserted, error } = await client
    .from("planned_day_items")
    .insert({
      template_id: input.templateId,
      family_id: admin.familyId,
      position: insertAt,
      day_segment: normalizeDaySegment(input.daySegment),
      activity_concept_id: conceptUuid,
      concept_key: input.conceptKey,
      label: input.label,
      symbol: input.symbol ?? "□",
      min_duration_seconds: input.minDurationSeconds ?? 0,
      estimated_duration_minutes:
        typeof input.estimatedDurationMinutes === "number" && input.estimatedDurationMinutes > 0
          ? Math.min(1440, Math.round(input.estimatedDurationMinutes))
          : null,
      source: "template",
      is_locked: false,
      parent_item_id: input.parentItemId ?? null,
    })
    .select("id")
    .single();
  if (error || !inserted) throw new Error(`template-item-insert-failed:${error?.message}`);
  return { ok: true, plannedDayItemId: inserted.id as string };
}

export async function reorderDayTemplate(
  accessToken: string,
  input: { templateId: string; orderedItemIds: string[] },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  await Promise.all(
    input.orderedItemIds.map((id, position) =>
      client
        .from("planned_day_items")
        .update({ position, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("template_id", input.templateId)
        .eq("family_id", admin.familyId),
    ),
  );
  return { ok: true };
}

/* Phase 4 follow-up — Saved Routines toolbox */

type SavedRoutineRow = {
  id: string;
  name: string;
  symbol: string;
  routine_color: string;
  is_archived?: boolean;
  updated_at: string;
};

type SavedRoutineItemRow = {
  id: string;
  saved_routine_id: string;
  position: number;
  concept_key: string;
  label: string;
  symbol: string;
  day_segment: string;
  min_duration_seconds: number;
  estimated_duration_minutes: number | null;
};

export async function listSavedRoutines(
  accessToken: string,
  options?: { includeArchived?: boolean },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  let query = client
    .from("saved_routines")
    .select("id, name, symbol, routine_color, is_archived, updated_at")
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (!options?.includeArchived) {
    query = query.eq("is_archived", false);
  }
  const { data: routines } = await query.order("updated_at", { ascending: false });
  const rows = (routines ?? []) as SavedRoutineRow[];
  if (rows.length === 0)
    return { routines: [] as Array<SavedRoutineRow & { items: SavedRoutineItemRow[] }> };

  const ids = rows.map((r) => r.id);
  const { data: itemsData } = await client
    .from("saved_routine_items")
    .select(
      "id, saved_routine_id, position, concept_key, label, symbol, day_segment, min_duration_seconds, estimated_duration_minutes",
    )
    .in("saved_routine_id", ids)
    .order("position", { ascending: true });
  const items = (itemsData ?? []) as SavedRoutineItemRow[];
  const byRoutine = new Map<string, SavedRoutineItemRow[]>();
  for (const it of items) {
    const arr = byRoutine.get(it.saved_routine_id) ?? [];
    arr.push(it);
    byRoutine.set(it.saved_routine_id, arr);
  }
  return {
    routines: rows.map((r) => ({ ...r, items: byRoutine.get(r.id) ?? [] })),
  };
}

export async function saveItemAsRoutine(
  accessToken: string,
  input: { plannedDayItemId: string; name?: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;

  const { data: parent } = await client
    .from("planned_day_items")
    .select("id, family_id, label, symbol, routine_color, is_routine, parent_item_id")
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!parent) throw new Error("planned-item-not-found");
  if (!parent.is_routine) throw new Error("planned-item-not-routine");

  const { data: children } = await client
    .from("planned_day_items")
    .select(
      "position, concept_key, label, symbol, day_segment, min_duration_seconds, estimated_duration_minutes",
    )
    .eq("parent_item_id", input.plannedDayItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .order("position", { ascending: true });

  const { data: inserted, error: insertErr } = await client
    .from("saved_routines")
    .insert({
      family_id: admin.familyId,
      name: (input.name ?? parent.label ?? "Routine").trim() || "Routine",
      symbol: parent.symbol ?? "🌅",
      routine_color: parent.routine_color ?? "blue",
      created_by: admin.userId,
    })
    .select("id")
    .single();
  if (insertErr || !inserted) throw new Error(`saved-routine-insert-failed:${insertErr?.message}`);

  const childRows = (children ?? []) as Array<{
    position: number;
    concept_key: string | null;
    label: string;
    symbol: string | null;
    day_segment: string | null;
    min_duration_seconds: number | null;
    estimated_duration_minutes: number | null;
  }>;
  if (childRows.length > 0) {
    const payload = childRows.map((c, idx) => ({
      saved_routine_id: inserted.id,
      family_id: admin.familyId,
      position: idx,
      concept_key: c.concept_key ?? "activity",
      label: c.label,
      symbol: c.symbol ?? "□",
      day_segment: c.day_segment ?? "morning",
      min_duration_seconds: c.min_duration_seconds ?? 0,
      estimated_duration_minutes: c.estimated_duration_minutes ?? null,
    }));
    const { error: itemsErr } = await client.from("saved_routine_items").insert(payload);
    if (itemsErr) throw new Error(`saved-routine-items-insert-failed:${itemsErr.message}`);
  }

  // Link the source container so later edits of this routine flow forward.
  await client
    .from("planned_day_items")
    .update({ saved_routine_id: inserted.id })
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId);

  return { ok: true, savedRoutineId: inserted.id as string };
}

export async function deleteSavedRoutine(accessToken: string, savedRoutineId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { error } = await client
    .from("saved_routines")
    .update({ is_deleted: true, updated_at: new Date().toISOString() })
    .eq("id", savedRoutineId)
    .eq("family_id", admin.familyId);
  if (error) throw new Error(`saved-routine-delete-failed:${error.message}`);
  return { ok: true };
}

export async function updateSavedRoutine(
  accessToken: string,
  input: {
    savedRoutineId: string;
    name?: string;
    symbol?: string;
    routineColor?: string;
    isArchived?: boolean;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof input.name === "string") {
    const trimmed = input.name.trim();
    if (trimmed.length === 0) throw new Error("saved-routine-name-required");
    patch.name = trimmed.slice(0, 80);
  }
  if (typeof input.symbol === "string" && input.symbol.length > 0) {
    patch.symbol = input.symbol.slice(0, 8);
  }
  if (typeof input.routineColor === "string" && input.routineColor.length > 0) {
    patch.routine_color = input.routineColor;
  }
  if (typeof input.isArchived === "boolean") {
    patch.is_archived = input.isArchived;
  }
  const { error } = await client
    .from("saved_routines")
    .update(patch)
    .eq("id", input.savedRoutineId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false);
  if (error) throw new Error(`saved-routine-update-failed:${error.message}`);
  return { ok: true };
}

async function loadSavedRoutineForInstantiate(
  client: any,
  familyId: string,
  savedRoutineId: string,
) {
  const { data: routine } = await client
    .from("saved_routines")
    .select("id, name, symbol, routine_color")
    .eq("id", savedRoutineId)
    .eq("family_id", familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!routine) throw new Error("saved-routine-not-found");
  const { data: items } = await client
    .from("saved_routine_items")
    .select(
      "position, concept_key, label, symbol, day_segment, min_duration_seconds, estimated_duration_minutes",
    )
    .eq("saved_routine_id", savedRoutineId)
    .order("position", { ascending: true });
  return {
    routine,
    items: (items ?? []) as Array<{
      position: number;
      concept_key: string;
      label: string;
      symbol: string;
      day_segment: string;
      min_duration_seconds: number;
      estimated_duration_minutes: number | null;
    }>,
  };
}

export async function instantiateSavedRoutine(
  accessToken: string,
  input: {
    savedRoutineId: string;
    target:
      | { kind: "plan"; planDate: string; insertAt?: number; beforeItemId?: string | null }
      | { kind: "template"; templateId: string; insertAt?: number };
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { routine, items } = await loadSavedRoutineForInstantiate(
    client,
    admin.familyId,
    input.savedRoutineId,
  );

  if (input.target.kind === "plan") {
    const day = await ensurePlannedDayId(admin.familyId, admin.userId, input.target.planDate);
    const { data: result, error } = await client.rpc("insert_flat_saved_routine", {
      p_family_id: admin.familyId, p_day_id: day.id, p_routine_id: routine.id,
      p_index: input.target.insertAt ?? null, p_before_id: input.target.beforeItemId ?? null,
      p_actor: admin.userId,
    });
    if (error) throw new Error(`routine-instantiate-failed:${error.message}`);
    return result as { ok: true; parentItemId: string; itemIds: string[]; instanceId: string };
  }

  // Ensure activity concept for the parent (label-based fallback uses key "routine").
  const parentConceptUuid = await ensureActivityConcept(admin.familyId, admin.userId, {
    conceptId: "routine",
    label: routine.name,
    symbol: routine.symbol,
    minDurationSeconds: 0,
  } as any);

  const parentScopeFilter = { column: "template_id", value: input.target.templateId };

  // Compute parent insert position among top-level siblings of the same scope.
  const { data: siblingsRows } = await client
    .from("planned_day_items")
    .select("id, position, parent_item_id")
    .eq(parentScopeFilter.column, parentScopeFilter.value)
    .eq("is_deleted", false)
    .order("position", { ascending: true });
  const allSiblings = (siblingsRows ?? []) as Array<{
    id: string;
    position: number;
    parent_item_id: string | null;
  }>;
  const topSiblings = allSiblings.filter((r) => r.parent_item_id === null);
  const insertAt = Math.max(
    0,
    Math.min(input.target.insertAt ?? topSiblings.length, topSiblings.length),
  );

  // `insertAt` is an INDEX, never a position value: after every normalisation
  // positions run 0, 10, 20 … so writing the index as a position dropped the
  // routine near the top of the day. We drop it into the gap between its
  // neighbours instead — exactly like `addPlannedItem` — and let
  // `day_flow_normalize_order` renumber (and bump the revision) afterwards.
  // Shifting siblings by +1 one-by-one was the old source of duplicate
  // positions and of routine children colliding with the flat level.
  const beforeItemId = null;
  const slotPosition =
    (beforeItemId ? positionBeforeItem(topSiblings, beforeItemId) : null) ??
    insertPositionBetween(topSiblings, insertAt);

  const parentInsertPayload: Record<string, unknown> = {
    family_id: admin.familyId,
    position: slotPosition,

    day_segment: "morning",
    activity_concept_id: parentConceptUuid,
    concept_key: "routine",
    label: routine.name,
    symbol: routine.symbol,
    min_duration_seconds: 0,
    source: "template",
    is_locked: false,
    parent_item_id: null,
    is_routine: true,
    routine_color: routine.routine_color,
    saved_routine_id: routine.id,
  };
  parentInsertPayload.template_id = input.target.templateId;

  const { data: parentInserted, error: parentErr } = await client
    .from("planned_day_items")
    .insert(parentInsertPayload)
    .select("id")
    .single();
  if (parentErr || !parentInserted) {
    throw new Error(`routine-instantiate-failed:${parentErr?.message}`);
  }

  // Insert children, ensuring concepts as we go.
  for (let idx = 0; idx < items.length; idx += 1) {
    const child = items[idx];
    const conceptUuid = await ensureActivityConcept(admin.familyId, admin.userId, {
      conceptId: child.concept_key,
      label: child.label,
      symbol: child.symbol,
      minDurationSeconds: child.min_duration_seconds,
    } as any);
    const childPayload: Record<string, unknown> = {
      family_id: admin.familyId,
      // 10er steps mirror the canonical numbering, so a child never shares a
      // position value with a top-level row before normalisation runs.
      position: idx * 10,

      day_segment: child.day_segment,
      activity_concept_id: conceptUuid,
      concept_key: child.concept_key,
      label: child.label,
      symbol: child.symbol,
      min_duration_seconds: child.min_duration_seconds,
      estimated_duration_minutes: child.estimated_duration_minutes,
      source: "template",
      is_locked: false,
      parent_item_id: parentInserted.id,
    };
    childPayload.template_id = input.target.templateId;
    const { error: childErr } = await client.from("planned_day_items").insert(childPayload);
    if (childErr) throw new Error(`routine-child-insert-failed:${childErr.message}`);
  }

  return { ok: true, parentItemId: parentInserted.id as string };
}

// ─── Routine editing & forward propagation ───────────────────────────────
// Saved routine = master. Edits flow to templates, future days and the
// not-yet-started part of today. Past days are never rewritten.

export type SavedRoutineStepInput = {
  conceptKey: string;
  label: string;
  symbol: string;
  minDurationSeconds: number;
  estimatedDurationMinutes: number | null;
};

export async function replaceSavedRoutineSteps(
  accessToken: string,
  input: { savedRoutineId: string; steps: SavedRoutineStepInput[] },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: routine } = await client
    .from("saved_routines")
    .select("id")
    .eq("id", input.savedRoutineId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!routine) throw new Error("saved-routine-not-found");
  const { error: delErr } = await client
    .from("saved_routine_items")
    .delete()
    .eq("saved_routine_id", input.savedRoutineId);
  if (delErr) throw new Error(`saved-routine-items-delete-failed:${delErr.message}`);
  if (input.steps.length > 0) {
    const payload = input.steps.map((s, idx) => ({
      saved_routine_id: input.savedRoutineId,
      family_id: admin.familyId,
      position: idx,
      concept_key: s.conceptKey,
      label: s.label,
      symbol: s.symbol || "□",
      day_segment: "morning",
      min_duration_seconds: s.minDurationSeconds ?? 0,
      estimated_duration_minutes: s.estimatedDurationMinutes ?? null,
    }));
    const { error } = await client.from("saved_routine_items").insert(payload);
    if (error) throw new Error(`saved-routine-items-insert-failed:${error.message}`);
  }
  await client
    .from("saved_routines")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", input.savedRoutineId);
  return { ok: true };
}

/** Counts of instances an edit would reach (for the confirm dialog). */
export async function previewSavedRoutineReach(accessToken: string, savedRoutineId: string) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const instances = await loadRoutineInstances(admin.familyId, savedRoutineId);
  const today = elijaDayKey();
  const counts = { template: 0, future: 0, today: 0, past: 0 };
  for (const inst of instances) counts[classifyRoutineInstance(inst.scope, today)] += 1;
  return counts;
}

async function loadRoutineInstances(familyId: string, savedRoutineId: string) {
  const client = supabaseAdmin as any;
  const { data } = await client
    .from("planned_day_items")
    .select("id, planned_day_id, template_id, planned_days(plan_date, is_locked)")
    .eq("family_id", familyId)
    .eq("saved_routine_id", savedRoutineId)
    .eq("is_routine", true)
    .eq("is_deleted", false);
  return (
    (data ?? []) as Array<{
      id: string;
      planned_day_id: string | null;
      template_id: string | null;
      planned_days: { plan_date: string; is_locked: boolean | null } | null;
    }>
  )
    .filter((r) => r.template_id || r.planned_days)
    .map((r) => ({
      id: r.id,
      plannedDayId: r.planned_day_id,
      templateId: r.template_id,
      locked: !!r.planned_days?.is_locked,
      scope: (r.template_id
        ? { kind: "template" }
        : { kind: "day", planDate: r.planned_days!.plan_date }) as RoutineInstanceScope,
    }));
}

export async function propagateSavedRoutine(
  accessToken: string,
  input: {
    savedRoutineId: string;
    targets: { templates: boolean; futureDays: boolean; today: boolean };
    /** Instance that already holds the new steps (the one just edited live). */
    skipItemId?: string;
  },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { routine, items } = await loadSavedRoutineForInstantiate(
    client,
    admin.familyId,
    input.savedRoutineId,
  );
  const today = elijaDayKey();
  const instances = await loadRoutineInstances(admin.familyId, input.savedRoutineId);
  const conceptCache = new Map<string, string>();
  async function conceptFor(step: (typeof items)[number]) {
    const hit = conceptCache.get(step.concept_key);
    if (hit) return hit;
    const uuid = await ensureActivityConcept(admin.familyId, admin.userId, {
      conceptId: step.concept_key,
      label: step.label,
      symbol: step.symbol,
      minDurationSeconds: step.min_duration_seconds,
    } as any);
    conceptCache.set(step.concept_key, uuid);
    return uuid;
  }

  const touchedDays = new Set<string>();
  const result = { templates: 0, futureDays: 0, today: 0, skippedPast: 0, skippedClosed: 0 };
  for (const inst of instances) {
    if (inst.id === input.skipItemId) continue;
    const target = classifyRoutineInstance(inst.scope, today);
    if (target === "past") {
      result.skippedPast += 1;
      continue;
    }
    if (target === "template" && !input.targets.templates) continue;
    if (target === "future" && !input.targets.futureDays) continue;
    if (target === "today" && !input.targets.today) continue;
    if (inst.locked) continue;

    const { data: childRows } = await client
      .from("planned_day_items")
      .select("id, position, completed_at, child_vetoed_at")
      .eq("parent_item_id", inst.id)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("position", { ascending: true });
    const existing = (
      (childRows ?? []) as Array<{
        id: string;
        position: number;
        completed_at: string | null;
        child_vetoed_at: string | null;
      }>
    ).map((c) => ({
      id: c.id,
      position: c.position,
      completed: !!c.completed_at,
      started: !!c.completed_at || !!c.child_vetoed_at,
    }));
    let containerActive = false;
    let containerClosed = false;
    if (target === "today") {
      const { data: parentRow } = await client
        .from("planned_day_items")
        .select("start_time, completed_at, child_vetoed_at")
        .eq("id", inst.id)
        .maybeSingle();
      const startMin = hhmmToMinutes(parentRow?.start_time ?? null);
      containerActive = startMin !== null && startMin <= berlinMinutesOfDay();
      containerClosed = !!parentRow?.completed_at || !!parentRow?.child_vetoed_at;
    }
    const planChange = planRoutineChildReplace(
      target,
      existing,
      items.length,
      containerActive,
      containerClosed,
    );
    if (!planChange) {
      if (containerClosed) result.skippedClosed += 1;
      continue;
    }

    const nowIso = new Date().toISOString();
    if (planChange.retireIds.length > 0) {
      const { error } = await client
        .from("planned_day_items")
        .update({ is_deleted: true, deleted_at: nowIso, deletion_reason: "routine_master_update" })
        .in("id", planChange.retireIds)
        .eq("family_id", admin.familyId);
      if (error) throw new Error(`routine-propagate-retire-failed:${error.message}`);
    }
    const keptMax = existing
      .filter((c) => !planChange.retireIds.includes(c.id))
      .reduce((m, c) => Math.max(m, c.position), -10);
    const fresh = items.slice(planChange.appendFromIndex);
    for (let idx = 0; idx < fresh.length; idx += 1) {
      const step = fresh[idx];
      const payload: Record<string, unknown> = {
        family_id: admin.familyId,
        position: keptMax + 10 * (idx + 1),
        day_segment: step.day_segment,
        activity_concept_id: await conceptFor(step),
        concept_key: step.concept_key,
        label: step.label,
        symbol: step.symbol,
        min_duration_seconds: step.min_duration_seconds,
        estimated_duration_minutes: step.estimated_duration_minutes,
        source: inst.templateId ? "template" : "manual",
        is_locked: false,
        parent_item_id: inst.id,
      };
      if (inst.templateId) payload.template_id = inst.templateId;
      else payload.planned_day_id = inst.plannedDayId;
      const { error } = await client.from("planned_day_items").insert(payload);
      if (error) throw new Error(`routine-propagate-insert-failed:${error.message}`);
    }
    // Container look (name, symbol, colour) follows the master too.
    await client
      .from("planned_day_items")
      .update({ label: routine.name, symbol: routine.symbol, routine_color: routine.routine_color })
      .eq("id", inst.id)
      .eq("family_id", admin.familyId);

    if (target === "template") result.templates += 1;
    else if (target === "future") result.futureDays += 1;
    else result.today += 1;
    if (inst.plannedDayId) touchedDays.add(inst.plannedDayId);
  }

  for (const dayId of touchedDays) {
    await normalizeDayFlowOrder(admin.familyId, admin.userId, dayId, "reordered", null, {
      routine: true,
      label: routine.name,
      source: "routine_master_update",
    });
  }
  await logPlannerAudit(admin.familyId, admin.userId, "saved_routine.propagate", {
    savedRoutineId: input.savedRoutineId,
    targets: input.targets,
    fromLiveItemId: input.skipItemId ?? null,
    ...result,
  });
  return { ok: true, ...result };
}

/**
 * Live → master: copy the edited day routine's steps into its saved routine
 * (creating + linking one when none exists), then flow forward.
 */
export async function syncRoutineFromDayItem(
  accessToken: string,
  input: { plannedDayItemId: string },
) {
  const admin = await getVerifiedAdminFamily(accessToken);
  const client = supabaseAdmin as any;
  const { data: parent } = await client
    .from("planned_day_items")
    .select("id, label, symbol, routine_color, is_routine, saved_routine_id")
    .eq("id", input.plannedDayItemId)
    .eq("family_id", admin.familyId)
    .eq("is_deleted", false)
    .maybeSingle();
  if (!parent?.is_routine) throw new Error("planned-item-not-routine");
  let savedRoutineId = parent.saved_routine_id as string | null;
  if (!savedRoutineId) {
    const created = await saveItemAsRoutine(accessToken, { plannedDayItemId: parent.id });
    savedRoutineId = created.savedRoutineId;
  } else {
    const { data: children } = await client
      .from("planned_day_items")
      .select("concept_key, label, symbol, min_duration_seconds, estimated_duration_minutes")
      .eq("parent_item_id", parent.id)
      .eq("family_id", admin.familyId)
      .eq("is_deleted", false)
      .order("position", { ascending: true });
    await replaceSavedRoutineSteps(accessToken, {
      savedRoutineId,
      steps: ((children ?? []) as any[]).map((c) => ({
        conceptKey: c.concept_key ?? "activity",
        label: c.label,
        symbol: c.symbol ?? "□",
        minDurationSeconds: c.min_duration_seconds ?? 0,
        estimatedDurationMinutes: c.estimated_duration_minutes ?? null,
      })),
    });
    await updateSavedRoutine(accessToken, {
      savedRoutineId,
      name: parent.label,
      symbol: parent.symbol ?? undefined,
      routineColor: parent.routine_color ?? undefined,
    });
  }
  const propagated = await propagateSavedRoutine(accessToken, {
    savedRoutineId,
    targets: { templates: true, futureDays: true, today: false },
    skipItemId: parent.id,
  });
  return { ...propagated, savedRoutineId };
}
