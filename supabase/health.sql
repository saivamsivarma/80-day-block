-- Blocks wearables: tables for sign-ins and daily health numbers.
-- Run once in the SQL editor of the Supabase project Blocks already syncs with. Safe to run again.
create table if not exists public.block80_link (
  code text not null,
  src text not null,
  access text,
  refresh text,
  expires timestamptz,
  scope text,
  state text,          -- one-time value for a sign-in in progress
  state_at timestamptz,
  back text,           -- where to return after signing in
  error text,
  synced timestamptz,
  primary key (code, src)
);
create unique index if not exists block80_link_state on public.block80_link (state) where state is not null;

create table if not exists public.block80_health (
  code text not null,
  src text not null,
  d date not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (code, src, d)
);

alter table public.block80_link enable row level security;
alter table public.block80_health enable row level security;
-- No policies on purpose: the app's key can't read either table. Only the "health" function can.
revoke all on public.block80_link, public.block80_health from anon, authenticated;
grant all on public.block80_link, public.block80_health to service_role;
grant select on public.block80_sync to service_role;
notify pgrst, 'reload schema';
