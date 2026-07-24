
## Deliverable 1 — Inline core schemas (copy/paste into new CTO context)

### `public.family_settings` (31 columns, 1 row per family)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | NOT NULL | gen_random_uuid() | PK |
| family_id | uuid | NOT NULL | — | UNIQUE — one row per family |
| drive_inbox_folder_id | text | NULL | — | Google Drive folder polled by `drive-inbox-poll-10m` |
| drive_processed_folder_id | text | NULL | — | Destination after OCR success |
| metadata | jsonb | NOT NULL | `{}` | Free-form |
| created_at / updated_at | timestamptz | NOT NULL | now() | `trg_family_settings_touch` auto-updates |
| created_by / updated_by | uuid | NULL | — | Audit |
| is_deleted | boolean | NOT NULL | false | Soft delete |
| heartbeat_interval_minutes | int | NOT NULL | 60 | CHECK 5..720; legacy fallback for `brain_rules.heartbeatMinutes` |
| calendar_mode | text | NOT NULL | 'home_base' | CHECK in ('home_base','external_focus') |
| apple_health_token | text | NULL | — | Shortcut webhook bearer |
| apple_health_token_set_at | timestamptz | NULL | — | Token rotation timestamp |
| brain_rules | jsonb | NOT NULL | `{}` | Phase 9.7 thresholds — see `BRAIN_RULES_DEFAULTS` |
| brand_logo_url | text | NULL | — | Logo for splash + header |
| is_heartbeat_paused | boolean | NOT NULL | false | Super-admin only kill switch |
| proactive_prep_enabled | boolean | NOT NULL | true | Multi-day prep cron toggle |
| proactive_prep_lead_days | int | NOT NULL | 3 | Horizon window |
| system_output_language | text | NOT NULL | 'de' | i18n default for AI replies |
| reminder_web_days_before | int | NOT NULL | 7 | Web push lead |
| reminder_sms_days_before | int | NOT NULL | 2 | SMS lead |
| bear_unread_at | timestamptz | NULL | — | Drives bear-drawer red dot |
| daily_reminders_enabled | boolean | NOT NULL | true | Master toggle |
| timezone | text | NOT NULL | 'Europe/Berlin' | Frozen — see Berlin-only rule |
| nightly_hr_watchdog_enabled | boolean | NOT NULL | false | Cron toggle |
| kid_view_routine_display | text | NOT NULL | 'unpack' | CHECK in ('unpack','card') |
| night_mode_enabled | boolean | NOT NULL | false | Kid-view night UI |
| night_mode_type | text | NOT NULL | 'amber-lava' | 'amber-lava' \| 'sand-pendulum' |
| wake_up_time | text | NOT NULL | '06:30' | HH:MM |
| backfill_threshold_months | int | NOT NULL | 6 | CHECK 0..240 — medical document backfill gate |

**Indexes**: PK on `id`, UNIQUE on `family_id`.
**Trigger**: `trg_family_settings_touch` → `update_updated_at_column()`.

**RLS policies** (`authenticated` role):
- SELECT — `is_family_member(family_id) AND is_deleted = false`
- INSERT — `can_manage_family(family_id)`
- UPDATE — `can_manage_family(family_id)` (USING + WITH CHECK)

---

### `public.user_roles` (separate roles table — never on profiles)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| id | uuid | NOT NULL | gen_random_uuid() | PK |
| user_id | uuid | NOT NULL | — | references `auth.users` (no FK by Supabase convention) |
| family_id | uuid | NOT NULL | — | FK → `families(id)` |
| role | app_role | NOT NULL | — | enum: `admin`, `caregiver`, `viewer`, etc. (see `app_role`) |
| created_at / updated_at | timestamptz | NOT NULL | now() | `update_user_roles_updated_at` trigger |
| created_by / updated_by | uuid | NULL | — | Audit |
| is_deleted | boolean | NOT NULL | false | Soft delete |

**Indexes**: PK on `id`; UNIQUE `(user_id, family_id, role)`; partial `(user_id, family_id) WHERE is_deleted = false`.

**RLS policies** (`authenticated`):
- SELECT — `is_family_member(family_id)`
- INSERT — `created_by = auth.uid() AND (family.created_by = auth.uid() OR has_role(auth.uid(), family_id, 'admin'))`
- UPDATE — `has_role(auth.uid(), family_id, 'admin')`

**Security-definer functions** (called by every other table's RLS):
- `has_role(_user_id uuid, _family_id uuid, _role app_role) → bool`
- `is_family_member(_family_id uuid) → bool`
- `can_manage_family(_family_id uuid) → bool`

All three are `SECURITY DEFINER`, `STABLE`, `search_path = public`, and never reference `user_roles` recursively — they SELECT directly to avoid RLS recursion.

---

## Deliverable 2 — Write handover doc to /mnt/documents

Write `/mnt/documents/HANDOVER_CTO_2026-06-09.md` containing:

1. The full handover document from the previous turn (tech stack, core modules, critical logic, SSR airbag, engineering quirks, appendix file map).
2. **Appended section "Database Core Schemas"** with the two tables above verbatim (including RLS policies + security-definer helpers).
3. Footer: generation timestamp, branch name, test suite status (482/498 passing).

After writing, emit a `<presentation-artifact path="HANDOVER_CTO_2026-06-09.md" mime_type="text/markdown">` tag so it's downloadable.

No code, schema, or runtime changes — pure documentation artifact.
