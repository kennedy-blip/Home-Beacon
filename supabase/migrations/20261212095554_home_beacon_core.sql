-- Home Beacon core data. Namespaced so this can coexist with other apps in the selected Supabase project.
create table if not exists public.home_beacon_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  url text not null check (char_length(url) <= 2048),
  project_type text not null default 'Web app' check (project_type in ('Web app', 'Website', 'Android app', 'Other')),
  icon text not null default '⌂',
  color text not null default 'mint' check (color in ('mint', 'peach', 'yellow', 'lilac')),
  tags text[] not null default '{}',
  health_status text not null default 'unknown' check (health_status in ('unknown', 'live', 'degraded', 'down')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_beacon_projects_owner_created_idx
  on public.home_beacon_projects (owner_id, created_at desc);

create table if not exists public.home_beacon_announcements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'A note from Home' check (char_length(title) between 1 and 100),
  message text not null check (char_length(message) between 1 and 320),
  kind text not null default 'Banner' check (kind in ('Banner', 'Notice')),
  all_houses boolean not null default true,
  project_ids uuid[] not null default '{}',
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

create index if not exists home_beacon_announcements_owner_created_idx
  on public.home_beacon_announcements (owner_id, created_at desc);
create index if not exists home_beacon_announcements_active_idx
  on public.home_beacon_announcements (owner_id, is_active, starts_at, ends_at);

alter table public.home_beacon_projects enable row level security;
alter table public.home_beacon_announcements enable row level security;

-- A signed-in workspace owner can only access rows they own.
drop policy if exists "Home Beacon owners manage their projects" on public.home_beacon_projects;
create policy "Home Beacon owners manage their projects"
  on public.home_beacon_projects
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Home Beacon owners manage their announcements" on public.home_beacon_announcements;
create policy "Home Beacon owners manage their announcements"
  on public.home_beacon_announcements
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.home_beacon_projects to authenticated;
grant select, insert, update, delete on public.home_beacon_announcements to authenticated;

-- Enable row-change events for the authenticated dashboard. The RLS policies above
-- also scope rows visible to Realtime subscribers.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'home_beacon_projects'
    ) then
      alter publication supabase_realtime add table public.home_beacon_projects;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'home_beacon_announcements'
    ) then
      alter publication supabase_realtime add table public.home_beacon_announcements;
    end if;
  end if;
end $$;
