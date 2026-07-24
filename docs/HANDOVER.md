# Elija OS — Machine Truth Handover (2026-05-05)

## 1. Architecture & Tech Stack

**Frontend**
- React 19 + TypeScript (strict), Vite 7.
- **TanStack Start v1** (SSR + server functions). Router lives in `src/router.tsx`; root shell in `src/routes/__root.tsx`. File-based routing under `src/routes/` (flat dot-notation, e.g. `admin.bear.tsx`, `admin.timeline.tsx`).
- UI: Tailwind v4 (configured via `src/styles.css`), shadcn/ui (`src/components/ui/*`), lucide-react icons, sonner toasts.
- State: TanStack Query for server cache; local stores in `src/lib/offline/*` (IndexedDB via `elijaDb.ts` for offline planner). No Redux.
- PWA: `public/manifest.json` + `public/sw.js`. Brand favicon injected at runtime by `src/components/branding/BrandHeadInjector.tsx`.

**Backend**
- Lovable Cloud = Supabase (Postgres, Auth, Storage, pg_cron, pg_net). Project ref `dltjwmtwwnjqlktkqhix`.
- Server logic = TanStack `createServerFn` in `src/server/*.functions.ts` calling `*.server.ts` helpers. Public HTTP (webhooks, cron) under `src/routes/api/public/*`.
- Three Supabase clients (do not mix):
  - `@/integrations/supabase/client` — browser, RLS as user.
  - `@/integrations/supabase/auth-middleware` (`requireSupabaseAuth`) — server fn as user.
  - `@/integrations/supabase/client.server` (`supabaseAdmin`) — service-role, bypasses RLS. Used only inside `*.server.ts` and `/api/public/*`.
- Storage buckets: `medical-documents` (private; signed URLs via `medicalDocuments.server.ts`).
- RLS everywhere; access gated by SQL helpers `is_family_member(family_id)`, `can_manage_family(family_id)`, `has_role(uid, family_id, app_role)`.

**External Integrations**
- **Google Drive** — connector gateway `https://connector-gateway.lovable.dev/google_drive/drive/v3`. Used by `src/server/driveClient.server.ts` and the `drive-poll` cron. Single shared Drive (developer's account, not per-user OAuth).
- **Lovable AI Gateway** — `https://ai.gateway.lovable.dev/v1/chat/completions`, key `LOVABLE_API_KEY`. Models in use: `google/gemini-2.5-flash` (heartbeat, proactive prep, OCR summarisation), `google/gemini-2.5-pro` (deep reasoning paths in `bearAgent`).
- **Twilio** — connector gateway `https://connector-gateway.lovable.dev/twilio`, key `TWILIO_API_KEY`, sender number `TWILIO_FROM_NUMBER`. SMS in/out: inbound `src/routes/api/public/sms-inbound.ts`, outbound via `bearAgent` tool `queue_sms` and the reminders cron.
- **Google Calendar** — `src/server/googleCalendar.server.ts` (read-only sync of family calendar into planner).
- **Apple Health** — webhook ingest at `src/routes/api/public/ingest/apple-health.ts`, secured by `apple_health_token` in `family_settings`.

## 2. Identity Graph & Access Control

**Super Admin** = `families.created_by`. Set on family creation, immutable. Used by `getVerifiedAdminFamily(accessToken)` (in `plannerSync.server.ts`) as the authority check for every admin server fn. There is currently **one** family in production.

**Roles table**: `user_roles(user_id, family_id, role app_role)` — enum `admin | caregiver | viewer`. Never store roles on `profiles`. RLS uses `has_role()` SECURITY DEFINER function to avoid recursion.

**Unified profile graph** (one human ↔ many representations):
- `profiles(id=auth.uid, display_name, …)` — base auth identity.
- `user_roles` — what they can do in a family.
- `caregiver_profiles` — soft persona: pronouns, timezone, quiet hours, preferred_channel (`sms|web|either`), preferred_language, comm_style, escalation_priority. Drives Bear-Brother addressing + which parent gets paged first.
- `parent_phone_links(family_id, phone_e164, twilio_number, user_id?, display_name)` — verified phone numbers. The reminders cron iterates **all** rows for the family (both Mom and Dad get the SMS). Inbound SMS matches sender E.164 → caregiver.
- `family_invites(family_id, email, role, accepted_at, …)` — admin-issued onboarding tokens.
- `elija_devices` + `device_sessions` — child-side iPad PIN auth (separate from caregiver auth). PIN hashed; admin master PIN in `admin_master_pin`, brute-force throttled via `admin_pin_attempts`.

## 3. Core Subsystems & Workflows

### 3.1 Bear-Brother AI

Single chokepoint for AI identity: `src/server/aiCore.server.ts`.
- `ai_core_identity` is **append-only**; latest row = active. `getActiveCore(familyId)` cached 5 min.
- `composeSystemPrompt(familyId, taskPrompt, {caregiverBlock, childProfileBlock})` returns `IDENTITY → OUTPUT LANGUAGE LOCK → child profile → caregiver block → task body`.
- **Language Lock**: reads `family_settings.system_output_language` (default `'de'`) and injects a NON-NEGOTIABLE block forcing all user-facing text into that language regardless of source document language. Applied to: `bearAgent`, `agentBrain` heartbeat, `proactive-prep` cron, SMS replies.

`src/server/agentBrain.server.ts` (`runHeartbeat`):
1. Throttled by `family_settings.heartbeat_interval_minutes` unless `eventType` triggered (DB trigger bypass).
2. Hard kill via `family_settings.is_heartbeat_paused` (Super Admin toggle, surfaced in `HeartbeatPauseToggle.tsx`).
3. Loads context: planner snapshot, recent unified messages, pending notifications, brain rules, child profile.
4. Calls Lovable AI Gateway with composed system prompt → Gemini emits structured tool calls.
5. Tools executed by `src/server/bearAgent.server.ts` registry: `queue_sms`, `notify_caregiver`, `propose_planner_change`, `add_future_item`, `log_event`, `request_human_review`, etc. Each tool writes to its table + appends an `ai_proposals` row when human review required. Trace persisted in `agent_thoughts` (one row per tick: prompt_hash, model, latency, tool_calls, decisions, skipped).
6. `runHeartbeatForAllFamilies(trigger)` fans out — invoked by the cron and by the `/api/public/agent/think` HTTP endpoint.

`src/server/unifiedChat.server.ts` (`postWebMessage`):
- Writes parent message → `unified_messages`.
- Builds 20-msg history window + `buildMentionContextBlock` (parses `#[Title](doc:uuid)` mentions, fetches `documents_registry` row + OCR excerpt + summary, injects as synthetic system message).
- Runs `bearAgent` with `channel:"web"` → persists AI reply with `tool_calls`, `core_identity_id`, `in_reply_to_id`.

### 3.2 Automated Drive Ingestion

- Schedule (migration `20260505093258_*.sql`): `pg_cron` job `drive-inbox-poll-10m` runs every 10 min, posts to `https://elija.life/api/public/cron/drive-poll` with `x-cron-secret` from `agent_runtime_config.cron_secret`.
- Earlier migration `20260504134237_*.sql` enables `pg_cron` + `pg_net` and seeds `agent_runtime_config`.
- `src/routes/api/public/cron/drive-poll.ts` calls `pollDriveInbox()` per family with `proactive_prep_enabled`. Per family it reads `family_settings.drive_inbox_folder_id`, downloads new PDFs via the gateway, uploads to Storage `medical-documents/{family}/{uuid}.pdf`, inserts `documents_registry` row, then calls OCR.
- `src/server/ocr.server.ts` runs Gemini-based extraction on the PDF bytes (text + structured JSON: type, document_date, summary, todos[]). Result written to `documents_registry.metadata.{ocr_text, summary, structured}` and `document_type`/`document_date` columns. For each detected todo it inserts a `future_timeline_items` row with `source_document_id` set.
- After successful ingest the original Drive file is moved to `drive_processed_folder_id`. Every attempt logged in `drive_ingest_log`.

### 3.3 Medical Workflows (Epic 9.12)

Schema additions (migration `20260505154108_*.sql`):
- `future_timeline_items.source_document_id, ai_draft, ai_draft_generated_at, ai_draft_model, resolution_storage_path, resolution_uploaded_at, reminder_web_sent_at, reminder_sms_sent_at`.
- `family_settings.proactive_prep_enabled, proactive_prep_lead_days, system_output_language, reminder_web_days_before, reminder_sms_days_before, bear_unread_at`.

Server: `src/server/medicalDocuments.{server,functions}.ts`
- `getDocumentBundle(documentId)` → registry row + signed PDF URL (5 min TTL) + linked `future_timeline_items`.
- `refineDraft(itemId, instructions)` → re-runs Gemini with current draft + parent's nudge.
- `uploadResolution(itemId, file)` → writes to `medical-documents/{family}/resolutions/…` and stamps `resolution_*`.

UI: `src/components/admin/medical/`
- `MedicalDocumentDrawerProvider.tsx` listens for global `bear:open-document` CustomEvent (dispatched by Timeline badges, mention chips, anywhere) and mounts the drawer.
- `MedicalDocumentDrawer.tsx` — responsive: mobile = Tabs (Document | To-Dos), desktop = 2-column (PDF iframe left, stack right).
- `TodoCardStack.tsx` — 4-card vertical stack per linked item: **Info → AI Action → Draft → Resolution**. Includes `.ics` blob + Google Calendar deeplink generation (`buildIcs`).

Mention deep-linking: `src/lib/medical/docMentions.ts` defines token `#[Title](doc:<uuid>)` and `DOC_MENTION_RE`. `MessageBubble.tsx`'s `MentionRichText` parses tokens → renders chip → click dispatches `bear:open-document`. Sessionstorage key `bear:pending-mention` carries seeds from drawer → chat composer (`admin.bear.tsx` consumes & clears).

Proactive Prep: `src/routes/api/public/cron/proactive-prep.ts`. For each family with `proactive_prep_enabled`, picks `future_timeline_items` due within `proactive_prep_lead_days`, missing `ai_draft`, status pending/in_progress, calls Gemini with composed prompt (Language Lock applies), writes `ai_draft` (≤8000 chars) + sets `family_settings.bear_unread_at = now()` to trigger the Bear nav glow.

### 3.4 Reminders Engine

`src/routes/api/public/cron/reminders.ts` (intended schedule: hourly via pg_cron — **see §5 debt**):
- For each family, scans `future_timeline_items` due within `reminder_web_days_before` and `reminder_sms_days_before`.
- Web reminder: writes `agent_notifications` row + sets `bear_unread_at` → Bear nav icon yellow pulsing glow (rendered in `src/routes/admin.tsx` AdminShell, conditional on `bear_unread_at > last_visit`).
- SMS reminder: iterates **every** `parent_phone_links` row for the family and calls Twilio gateway `POST /Accounts/.../Messages.json` with `From = link.twilio_number ?? TWILIO_FROM_NUMBER`. Body uses `system_output_language`. Stamps `reminder_sms_sent_at` to prevent re-sends.

## 4. System Configuration & Baseline Data Model

**Identity / persona tables** (admin UI in `src/routes/admin.settings.tsx` + drawers):
- `ai_core_identity` (append-only) — `name`, `core_directive` (40–6000 chars), `change_note`. Edited via `AiCoreSection.tsx`. Latest row = active. History viewer in same panel.
- `child_profiles` — `display_name` (default 'Elija'), `date_of_birth`, `pronouns`, `diagnosis`, `sensory_profile`, `communication_style`, `interests`, `triggers`, `rules_of_engagement`, `calming_strategies`, `freeform_notes`. UI: `ChildProfilePanel.tsx`. Injected as `childProfileBlock` into every prompt.
- `caregiver_profiles` (per parent) — see §2. UI: `CaregiverProfilesSection.tsx`.
- `parent_phone_links` — verified phones for SMS. UI: in settings under "Parent Phones".

**Family-level config — `family_settings`** (one row per family):
| Column | Default | Purpose |
|---|---|---|
| `is_heartbeat_paused` | false | Super Admin kill switch — stops `runHeartbeat`. |
| `heartbeat_interval_minutes` | 60 | Throttle floor for scheduled heartbeats. |
| `calendar_mode` | `home_base` | Planner mode (`home_base` / `travel`). |
| `proactive_prep_enabled` | true | Master toggle for Drive ingest + draft cron. |
| `proactive_prep_lead_days` | 3 | How far ahead to draft. |
| `system_output_language` | `de` | **Language Lock** for all AI output. |
| `reminder_web_days_before` | 7 | Web glow lead time. |
| `reminder_sms_days_before` | 2 | SMS lead time. |
| `bear_unread_at` | null | Triggers Bear nav glow when newer than last visit. |
| `drive_inbox_folder_id` | null | Source folder watched by drive-poll. |
| `drive_processed_folder_id` | null | Destination after ingest. |
| `apple_health_token` | null | Bearer token for Apple Health webhook. |
| `brand_logo_url` | null | **Currently unused** — see §5. |
| `brain_rules` | `{}` | Free-form JSON consumed by `BrainRulesPanel.tsx` + agent. |

**Brain rules** — `BrainRulesPanel.tsx` writes structured JSON into `family_settings.brain_rules` (heartbeat cadence overrides, escalation thresholds, mute patterns).

**Day templates / planner** — `day_templates` + `day_template_blocks` editable via `DayTemplatesEditor.tsx`. Drive runtime planner state in `planner_*` tables (see types).

**Suggested activity queue** — `suggested_activity_queue` + `SuggestedActivityQueueSection.tsx`.

**Tag system** — `family_tag_settings` (per-tag lucide icon).

**Day metric definitions** — `day_metric_definitions` (custom 1–5 scales for logbook, default seed includes mood + sleep).

**Runtime infra config (admin-only)** — `agent_runtime_config(think_url, cron_secret)`. Used by every `/api/public/cron/*` to authenticate inbound pg_cron POSTs (`x-cron-secret` header).

## 5. Current State & Known Technical Debt

**Operational**
- Caregiver auth (Supabase email/password + Google OAuth), child PIN auth, planner sync, day logbook, nutrition log, history timeline, document registry + OCR, unified chat, Drive auto-ingest (10-min cron), proactive prep cron, reminders cron, SMS in/out, Apple Health ingest, agent heartbeat, AI core history.
- Epic 9.12 (medical drawer + 4-card stack + mentions) is wired end-to-end and typecheck-green.

**Hardcoded workarounds / debt**
1. **Brand logo bypass**: `src/lib/branding/useBrandLogo.ts` returns the hardcoded `/elija-logo.png`. `family_settings.brand_logo_url` is dead. `BrandHeadInjector.tsx` mutates `<head>` at runtime because TanStack `head()` is static.
2. **Single shared Google Drive**: connector uses developer's OAuth, not per-family Drive. Multi-tenant requires per-user OAuth flow.
3. **Cron coverage incomplete**: only `drive-inbox-poll-10m` is scheduled in `pg_cron`. `proactive-prep` and `reminders` endpoints exist but **must still be added** to `pg_cron` (or an external scheduler). Manual POSTs work today.
4. **Lovable AI Gateway is the only LLM path** — no fallback if quota/outage hits. `agentBrain` will silently emit empty thoughts on 429.
5. **`agent_runtime_config.cron_secret` stored in plaintext** in DB (admin-only RLS, but service-role queries see it). Acceptable for now; rotate on incident.
6. **`elija.life` URL hardcoded** in the cron migration — preview/dev environments cannot be cron-tested without rewriting the schedule.
7. **Heartbeat fan-out is sequential** (`runHeartbeatForAllFamilies` for-loop). Fine at N=1 family; will need parallelism / queue once multi-tenant.
8. **OCR cost not metered** — every Drive PDF triggers Gemini Pro/Flash extraction; no monthly budget guard.
9. **`unified_messages` has no pagination cap server-side beyond 200/page**; year-bucketed listing assumes humanly-bounded volume.
10. **Drawer state is event-bus only** — no URL deep-link param yet. Refresh loses context.

**Watch during real-world test**
- Twilio delivery receipts — currently we don't ingest status callbacks; failed SMS won't surface.
- `bear_unread_at` only flips on; "last visit" tracking is client-local. Glow may persist across devices.
- Drive folder permissions — if the developer Google account loses access, `drive-poll` fails silently into `drive_ingest_log`.
- Language Lock relies on Gemini compliance; spot-check non-German uploads.
- `pg_cron` jobs run as Postgres role; ensure Supabase project stays `ACTIVE_HEALTHY` or polls back up via `cloud_status`.
