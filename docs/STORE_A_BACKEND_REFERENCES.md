# Store A (`planner_items`) — Backend References Audit

**Status:** Frontend is being migrated off `planner_items` (Store A) entirely.
This document inventories every server-side reference for a follow-up
`chore/drop-planner-items-table` PR.

## Frontend status (after this PR)

| Surface | Status |
|---|---|
| `src/components/admin/UnifiedDayTimeline.tsx` | ✅ Store B only |
| `src/server/bearAgent.server.ts` (add_planner_item mirror) | ✅ Mirror removed |
| `src/server/dayPlanCore.server.ts` | ✅ Store B only — new engine |
| `src/lib/sync/usePlannerSync.ts` (Kid View realtime) | ✅ Already on `planned_day_items` |
| `src/server/plannerSync.server.ts → getElijaDevicePlannerSnapshot` | ⚠️ Still has lazy back-fill bridge from `planner_items` for legacy queues — deferred |
| `src/routes/admin.live.tsx` Staging Sheet + `useAdminPlannerCloud` | ⚠️ Deferred — large surgical refactor scheduled for a follow-up commit on this branch |

## Backend references still touching `planner_items`

Each entry is classified as **read-only** (safe to leave) or **write-back**
(must migrate before dropping the table).

### Read-only (analytics / audit / cron snapshots)
- `src/server/biometricAlarms.server.ts`
- `src/server/biometricsLive.server.ts`
- `src/server/suggestedActivityQueue.server.ts`
- `src/server/lifeTimeline.server.ts`
- `src/server/devPreview.server.ts`
- `src/routes/api/public/cron/backup-db.ts`
- `src/routes/api/public/cron/special-interest-infusion.ts`
- `src/routes/api/public/cron/social-graph-memory.ts`
- `src/routes/api/public/cron/sleep-guardian.ts`
- `src/routes/api/public/cron/counterfactual-review.ts`
- `src/routes/api/public/cron/executive-scaffold.ts`
- `src/routes/api/public/cron/adaptive-replanning.ts`
- `src/routes/api/public/cron/linguistic-mirror.ts`
- `src/routes/api/public/cron/kid-ui-nudges.ts`
- `src/routes/api/public/cron/sensory-protection.ts`
- `src/routes/api/public/sms-inbound.ts`

### Write-back (must migrate before drop)
- `src/server/adminLive.server.ts` / `adminLiveMutations.server.ts` —
  legacy `liveAddItem` / `liveMergeQueueFn` family. Still called by
  `admin.live.tsx` Staging Sheet (deferred refactor).
- `src/server/plannerSync.server.ts → bootstrapPlannedDayFromLegacyPlannerItems` —
  one-shot back-fill; safe to remove once no offline iPad carries pre-Phase-8
  outbox mutations (7-day window).
- `src/server/agentBrain.server.ts` — verify any writes mirror to Store B.

## Cleanup roadmap (follow-up PRs)

1. **`feat/centralize-planning-engine`** (this PR) — new engine + server
   functions + bear mirror removal + audit doc.
2. **`refactor/admin-live-store-b`** — replace `admin.live.tsx` Staging
   Sheet with new "Standardtag anwenden" + "KI-Lücken füllen" dropdowns
   wired to `applyTemplateHardOverwriteFn` / `aiFillGapsFn`. Delete
   `useAdminPlannerCloud.ts`.
3. **`refactor/snapshot-no-legacy-bridge`** — drop the `planner_items`
   back-fill from `getElijaDevicePlannerSnapshot` once the 7-day outbox
   replay window has elapsed in production.
4. **`chore/drop-planner-items-table`** — migrate the read-only cron jobs
   above, then drop the table.
