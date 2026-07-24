create table if not exists public.admin_master_pin (
  id uuid primary key default gen_random_uuid(),
  pin_hash text not null,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create unique index if not exists admin_master_pin_singleton
  on public.admin_master_pin ((true));

alter table public.admin_master_pin enable row level security;

create trigger update_admin_master_pin_updated_at
  before update on public.admin_master_pin
  for each row execute function public.update_updated_at_column();

create table if not exists public.admin_pin_attempts (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null default false
);

create index if not exists idx_admin_pin_attempts_ip_time
  on public.admin_pin_attempts (ip_hash, attempted_at desc);

alter table public.admin_pin_attempts enable row level security;