-- ElijaOS Phase 1 Cloud schema foundation

create type public.app_role as enum ('admin', 'caregiver', 'viewer');

create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active_symbol_set_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.profiles (
  id uuid primary key,
  family_id uuid references public.families(id),
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  family_id uuid not null references public.families(id),
  role public.app_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (user_id, family_id, role)
);

create or replace function public.is_family_member(_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where family_id = _family_id
      and user_id = auth.uid()
      and is_deleted = false
  )
$$;

create or replace function public.has_role(_user_id uuid, _family_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = _user_id
      and family_id = _family_id
      and role = _role
      and is_deleted = false
  )
$$;

create or replace function public.can_manage_family(_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), _family_id, 'admin')
      or public.has_role(auth.uid(), _family_id, 'caregiver')
$$;

create table public.activity_concepts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  concept_key text not null,
  label text not null,
  category text,
  default_min_duration_seconds integer not null default 0,
  default_safe_space boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (family_id, concept_key)
);

create table public.symbol_sets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  name text not null,
  description text,
  license_notes text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

alter table public.families
  add constraint families_active_symbol_set_id_fkey
  foreign key (active_symbol_set_id) references public.symbol_sets(id);

create table public.symbol_assets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  symbol_set_id uuid not null references public.symbol_sets(id),
  activity_concept_id uuid not null references public.activity_concepts(id),
  storage_path text not null,
  alt_text text not null,
  visual_complexity integer not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (symbol_set_id, activity_concept_id)
);

create table public.elija_devices (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  device_name text not null,
  device_type text not null default 'ipad' check (device_type in ('ipad', 'iphone', 'other')),
  pin_hash text not null,
  last_seen_at timestamptz,
  last_location jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.device_sessions (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.elija_devices(id),
  family_id uuid not null references public.families(id),
  session_token_hash text not null,
  expires_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);

create table public.planner_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  activity_concept_id uuid not null references public.activity_concepts(id),
  position integer not null,
  status text not null default 'queued' check (status in ('queued', 'active', 'completed', 'skipped', 'forced_safe_space')),
  min_duration_seconds integer not null default 0,
  locked_until timestamptz,
  scheduled_for date not null default current_date,
  started_at timestamptz,
  completed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id),
  family_id uuid not null references public.families(id),
  activity_concept_id uuid not null references public.activity_concepts(id),
  position integer not null,
  min_duration_seconds integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.event_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  device_id uuid references public.elija_devices(id),
  planner_item_id uuid references public.planner_items(id),
  activity_concept_id uuid references public.activity_concepts(id),
  event_type text not null,
  occurred_at timestamptz not null default now(),
  location jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid null,
  is_deleted boolean not null default false
);

create table public.daily_logbook_entries (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  entry_date date not null,
  sleep_rating integer check (sleep_rating between 1 and 5),
  mood_rating integer check (mood_rating between 1 and 5),
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (family_id, entry_date)
);

create table public.nutrition_tags (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  tag_key text not null,
  label text not null,
  category text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (family_id, tag_key)
);

create table public.nutrition_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  log_date date not null,
  tag_keys text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false,
  unique (family_id, log_date)
);

create table public.documents_registry (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  document_type text,
  title text not null,
  document_date date,
  storage_bucket text not null default 'medical-documents',
  storage_path text not null,
  mime_type text not null default 'application/pdf',
  file_size_bytes bigint,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.health_metric_types (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  unit text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);

create table public.health_observations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  metric_type_id uuid not null references public.health_metric_types(id),
  observed_at timestamptz not null,
  value_numeric numeric,
  value_text text,
  unit text,
  source text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.sleep_sessions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  started_at timestamptz not null,
  ended_at timestamptz,
  duration_minutes integer,
  sleep_score numeric,
  source text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.sleep_phase_segments (
  id uuid primary key default gen_random_uuid(),
  sleep_session_id uuid not null references public.sleep_sessions(id),
  family_id uuid not null references public.families(id),
  phase text,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid null,
  updated_by uuid null,
  is_deleted boolean not null default false
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  actor_user_id uuid,
  action text not null,
  entity_table text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index idx_profiles_family_id on public.profiles(family_id);
create index idx_user_roles_user_family on public.user_roles(user_id, family_id) where is_deleted = false;
create index idx_activity_concepts_family on public.activity_concepts(family_id) where is_deleted = false;
create index idx_symbol_sets_family on public.symbol_sets(family_id) where is_deleted = false;
create index idx_symbol_assets_family_set on public.symbol_assets(family_id, symbol_set_id) where is_deleted = false;
create index idx_elija_devices_family on public.elija_devices(family_id) where is_deleted = false;
create index idx_device_sessions_token on public.device_sessions(session_token_hash) where is_deleted = false;
create index idx_planner_items_family_date_position on public.planner_items(family_id, scheduled_for, position) where is_deleted = false;
create index idx_event_logs_family_occurred on public.event_logs(family_id, occurred_at desc) where is_deleted = false;
create index idx_daily_logbook_family_date on public.daily_logbook_entries(family_id, entry_date) where is_deleted = false;
create index idx_nutrition_logs_family_date on public.nutrition_logs(family_id, log_date) where is_deleted = false;
create index idx_documents_registry_family on public.documents_registry(family_id) where is_deleted = false;
create index idx_health_observations_family_time on public.health_observations(family_id, observed_at desc) where is_deleted = false;
create index idx_sleep_sessions_family_start on public.sleep_sessions(family_id, started_at desc) where is_deleted = false;
create index idx_audit_events_family_time on public.audit_events(family_id, occurred_at desc);

create trigger update_families_updated_at before update on public.families for each row execute function public.update_updated_at_column();
create trigger update_profiles_updated_at before update on public.profiles for each row execute function public.update_updated_at_column();
create trigger update_user_roles_updated_at before update on public.user_roles for each row execute function public.update_updated_at_column();
create trigger update_activity_concepts_updated_at before update on public.activity_concepts for each row execute function public.update_updated_at_column();
create trigger update_symbol_sets_updated_at before update on public.symbol_sets for each row execute function public.update_updated_at_column();
create trigger update_symbol_assets_updated_at before update on public.symbol_assets for each row execute function public.update_updated_at_column();
create trigger update_elija_devices_updated_at before update on public.elija_devices for each row execute function public.update_updated_at_column();
create trigger update_device_sessions_updated_at before update on public.device_sessions for each row execute function public.update_updated_at_column();
create trigger update_planner_items_updated_at before update on public.planner_items for each row execute function public.update_updated_at_column();
create trigger update_templates_updated_at before update on public.templates for each row execute function public.update_updated_at_column();
create trigger update_template_items_updated_at before update on public.template_items for each row execute function public.update_updated_at_column();
create trigger update_daily_logbook_entries_updated_at before update on public.daily_logbook_entries for each row execute function public.update_updated_at_column();
create trigger update_nutrition_tags_updated_at before update on public.nutrition_tags for each row execute function public.update_updated_at_column();
create trigger update_nutrition_logs_updated_at before update on public.nutrition_logs for each row execute function public.update_updated_at_column();
create trigger update_documents_registry_updated_at before update on public.documents_registry for each row execute function public.update_updated_at_column();
create trigger update_health_metric_types_updated_at before update on public.health_metric_types for each row execute function public.update_updated_at_column();
create trigger update_health_observations_updated_at before update on public.health_observations for each row execute function public.update_updated_at_column();
create trigger update_sleep_sessions_updated_at before update on public.sleep_sessions for each row execute function public.update_updated_at_column();
create trigger update_sleep_phase_segments_updated_at before update on public.sleep_phase_segments for each row execute function public.update_updated_at_column();

alter table public.families enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.activity_concepts enable row level security;
alter table public.symbol_sets enable row level security;
alter table public.symbol_assets enable row level security;
alter table public.elija_devices enable row level security;
alter table public.device_sessions enable row level security;
alter table public.planner_items enable row level security;
alter table public.templates enable row level security;
alter table public.template_items enable row level security;
alter table public.event_logs enable row level security;
alter table public.daily_logbook_entries enable row level security;
alter table public.nutrition_tags enable row level security;
alter table public.nutrition_logs enable row level security;
alter table public.documents_registry enable row level security;
alter table public.health_metric_types enable row level security;
alter table public.health_observations enable row level security;
alter table public.sleep_sessions enable row level security;
alter table public.sleep_phase_segments enable row level security;
alter table public.audit_events enable row level security;

create policy "Users can create their own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Users can view family profiles" on public.profiles for select to authenticated using (id = auth.uid() or public.is_family_member(family_id));
create policy "Users can update their own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Authenticated users can create a family" on public.families for insert to authenticated with check (created_by = auth.uid());
create policy "Family members can view family" on public.families for select to authenticated using (public.is_family_member(id) and is_deleted = false);
create policy "Family managers can update family" on public.families for update to authenticated using (public.can_manage_family(id)) with check (public.can_manage_family(id));

create policy "Authenticated users can create initial own role" on public.user_roles for insert to authenticated with check (user_id = auth.uid() and created_by = auth.uid());
create policy "Family members can view roles" on public.user_roles for select to authenticated using (public.is_family_member(family_id));
create policy "Family admins can manage roles" on public.user_roles for update to authenticated using (public.has_role(auth.uid(), family_id, 'admin')) with check (public.has_role(auth.uid(), family_id, 'admin'));

create policy "Family members can view activity concepts" on public.activity_concepts for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create activity concepts" on public.activity_concepts for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update activity concepts" on public.activity_concepts for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view symbol sets" on public.symbol_sets for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create symbol sets" on public.symbol_sets for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update symbol sets" on public.symbol_sets for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view symbol assets" on public.symbol_assets for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create symbol assets" on public.symbol_assets for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update symbol assets" on public.symbol_assets for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view devices" on public.elija_devices for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family admins can create devices" on public.elija_devices for insert to authenticated with check (public.has_role(auth.uid(), family_id, 'admin'));
create policy "Family admins can update devices" on public.elija_devices for update to authenticated using (public.has_role(auth.uid(), family_id, 'admin')) with check (public.has_role(auth.uid(), family_id, 'admin'));

create policy "Family admins can view device sessions" on public.device_sessions for select to authenticated using (public.has_role(auth.uid(), family_id, 'admin'));
create policy "Family admins can manage device sessions" on public.device_sessions for insert to authenticated with check (public.has_role(auth.uid(), family_id, 'admin'));
create policy "Family admins can update device sessions" on public.device_sessions for update to authenticated using (public.has_role(auth.uid(), family_id, 'admin')) with check (public.has_role(auth.uid(), family_id, 'admin'));

create policy "Family members can view planner items" on public.planner_items for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create planner items" on public.planner_items for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update planner items" on public.planner_items for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view templates" on public.templates for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create templates" on public.templates for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update templates" on public.templates for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view template items" on public.template_items for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create template items" on public.template_items for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update template items" on public.template_items for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view event logs" on public.event_logs for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create event logs" on public.event_logs for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family admins can update event logs" on public.event_logs for update to authenticated using (public.has_role(auth.uid(), family_id, 'admin')) with check (public.has_role(auth.uid(), family_id, 'admin'));

create policy "Family members can view daily logbook" on public.daily_logbook_entries for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create daily logbook" on public.daily_logbook_entries for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update daily logbook" on public.daily_logbook_entries for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view nutrition tags" on public.nutrition_tags for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create nutrition tags" on public.nutrition_tags for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update nutrition tags" on public.nutrition_tags for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view nutrition logs" on public.nutrition_logs for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create nutrition logs" on public.nutrition_logs for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update nutrition logs" on public.nutrition_logs for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view documents" on public.documents_registry for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create documents" on public.documents_registry for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update documents" on public.documents_registry for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view health metric types" on public.health_metric_types for select to authenticated using (is_deleted = false);
create policy "Family members can view health observations" on public.health_observations for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create health observations" on public.health_observations for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update health observations" on public.health_observations for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view sleep sessions" on public.sleep_sessions for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create sleep sessions" on public.sleep_sessions for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update sleep sessions" on public.sleep_sessions for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view sleep phase segments" on public.sleep_phase_segments for select to authenticated using (public.is_family_member(family_id) and is_deleted = false);
create policy "Family managers can create sleep phase segments" on public.sleep_phase_segments for insert to authenticated with check (public.can_manage_family(family_id));
create policy "Family managers can update sleep phase segments" on public.sleep_phase_segments for update to authenticated using (public.can_manage_family(family_id)) with check (public.can_manage_family(family_id));

create policy "Family members can view audit events" on public.audit_events for select to authenticated using (public.is_family_member(family_id));
create policy "Family managers can create audit events" on public.audit_events for insert to authenticated with check (public.can_manage_family(family_id));

insert into public.health_metric_types (key, label, unit)
values
  ('heart_rate', 'Heart Rate', 'bpm'),
  ('spo2', 'Blood Oxygen', '%'),
  ('glucose', 'Glucose', 'mg/dL'),
  ('sleep_phase', 'Sleep Phase', null),
  ('sleep_score', 'Sleep Score', null)
on conflict (key) do nothing;

insert into storage.buckets (id, name, public)
values
  ('symbol-assets', 'symbol-assets', false),
  ('medical-documents', 'medical-documents', false),
  ('audio-assets', 'audio-assets', false)
on conflict (id) do nothing;

create policy "Family members can read symbol files" on storage.objects for select to authenticated using (
  bucket_id = 'symbol-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.is_family_member(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can add symbol files" on storage.objects for insert to authenticated with check (
  bucket_id = 'symbol-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can update symbol files" on storage.objects for update to authenticated using (
  bucket_id = 'symbol-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
) with check (
  bucket_id = 'symbol-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

create policy "Family members can read medical documents" on storage.objects for select to authenticated using (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = 'family'
  and public.is_family_member(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can add medical documents" on storage.objects for insert to authenticated with check (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can update medical documents" on storage.objects for update to authenticated using (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
) with check (
  bucket_id = 'medical-documents'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

create policy "Family members can read audio files" on storage.objects for select to authenticated using (
  bucket_id = 'audio-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.is_family_member(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can add audio files" on storage.objects for insert to authenticated with check (
  bucket_id = 'audio-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

create policy "Family managers can update audio files" on storage.objects for update to authenticated using (
  bucket_id = 'audio-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
) with check (
  bucket_id = 'audio-assets'
  and (storage.foldername(name))[1] = 'family'
  and public.can_manage_family(((storage.foldername(name))[2])::uuid)
);

alter publication supabase_realtime add table public.families;
alter publication supabase_realtime add table public.symbol_sets;
alter publication supabase_realtime add table public.symbol_assets;
alter publication supabase_realtime add table public.planner_items;
alter publication supabase_realtime add table public.event_logs;
alter publication supabase_realtime add table public.elija_devices;
