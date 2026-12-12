-- Extend Home Beacon with house signals, public discovery/maintenance settings,
-- announcement lifecycle states, and a private feedback inbox.
alter table public.home_beacon_projects
  add column if not exists discoverable boolean not null default false,
  add column if not exists feedback_enabled boolean not null default false,
  add column if not exists maintenance_mode boolean not null default false,
  add column if not exists maintenance_message text not null default 'We’ll be back shortly.',
  add column if not exists maintenance_until timestamptz,
  add column if not exists last_client_seen_at timestamptz,
  add column if not exists client_version text,
  add column if not exists github_repo text,
  add column if not exists vercel_project_url text;

alter table public.home_beacon_announcements
  add column if not exists state text not null default 'active';

update public.home_beacon_announcements
set state = case when is_active then 'active' else 'paused' end
where state = 'active' and not is_active;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'home_beacon_announcements_state_check'
      and conrelid = 'public.home_beacon_announcements'::regclass
  ) then
    alter table public.home_beacon_announcements
      add constraint home_beacon_announcements_state_check
      check (state in ('draft', 'scheduled', 'active', 'paused', 'withdrawn'));
  end if;
end $$;

create table if not exists public.home_beacon_feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.home_beacon_projects(id) on delete cascade,
  category text not null check (category in ('idea', 'issue', 'other')),
  message text not null check (char_length(message) between 1 and 1200),
  status text not null default 'new' check (status in ('new', 'reviewed', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_beacon_feedback_owner_created_idx
  on public.home_beacon_feedback (owner_id, created_at desc);
create index if not exists home_beacon_feedback_project_created_idx
  on public.home_beacon_feedback (project_id, created_at desc);

alter table public.home_beacon_feedback enable row level security;
drop policy if exists "Home Beacon owners manage their feedback" on public.home_beacon_feedback;
create policy "Home Beacon owners manage their feedback"
  on public.home_beacon_feedback
  for all to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

revoke all on public.home_beacon_feedback from anon, authenticated;
grant select, update, delete on public.home_beacon_feedback to authenticated;

create or replace function public.home_beacon_client_heartbeat(
  p_project_id uuid,
  p_client_version text default '2.0.0'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_client_version is null or char_length(p_client_version) > 40 then
    return false;
  end if;

  update public.home_beacon_projects
  set last_client_seen_at = now(),
      client_version = p_client_version,
      updated_at = now()
  where id = p_project_id
    and (last_client_seen_at is null or last_client_seen_at < now() - interval '30 seconds');

  return found;
end;
$function$;

create or replace function public.home_beacon_public_config(p_project_id uuid)
returns table (
  maintenance_mode boolean,
  maintenance_message text,
  feedback_enabled boolean,
  discoverable_count bigint
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    (p.maintenance_mode and (p.maintenance_until is null or p.maintenance_until > now())) as maintenance_mode,
    p.maintenance_message,
    p.feedback_enabled,
    (
      select count(*)
      from public.home_beacon_projects as other
      where other.owner_id = p.owner_id
        and other.id <> p.id
        and other.discoverable is true
    ) as discoverable_count
  from public.home_beacon_projects as p
  where p.id = p_project_id;
$function$;

create or replace function public.home_beacon_public_directory(p_project_id uuid)
returns table (
  id uuid,
  name text,
  url text,
  project_type text,
  icon text,
  color text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.name, p.url, p.project_type, p.icon, p.color
  from public.home_beacon_projects as source
  join public.home_beacon_projects as p on p.owner_id = source.owner_id
  where source.id = p_project_id
    and p.id <> source.id
    and p.discoverable is true
  order by p.name
  limit 12;
$function$;

create or replace function public.home_beacon_submit_feedback(
  p_project_id uuid,
  p_category text,
  p_message text,
  p_website text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner_id uuid;
begin
  -- Quietly accept bot honeypot submissions without storing them.
  if coalesce(p_website, '') <> '' then
    return true;
  end if;

  if p_category is null
     or p_category not in ('idea', 'issue', 'other')
     or p_message is null
     or char_length(trim(p_message)) < 1
     or char_length(p_message) > 1200 then
    return false;
  end if;

  select p.owner_id into v_owner_id
  from public.home_beacon_projects as p
  where p.id = p_project_id and p.feedback_enabled is true;

  if v_owner_id is null then
    return false;
  end if;

  -- Per-house cap keeps an unauthenticated public form from being spammed.
  if (
    select count(*)
    from public.home_beacon_feedback as f
    where f.project_id = p_project_id
      and f.created_at > now() - interval '1 minute'
  ) >= 5 then
    return false;
  end if;

  insert into public.home_beacon_feedback (owner_id, project_id, category, message)
  values (v_owner_id, p_project_id, p_category, trim(p_message));

  return true;
end;
$function$;

create or replace function public.home_beacon_public_feed(p_project_id uuid)
returns table (
  id uuid,
  title text,
  message text,
  kind text,
  starts_at timestamptz,
  ends_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select a.id, a.title, a.message, a.kind, a.starts_at, a.ends_at
  from public.home_beacon_announcements as a
  where a.is_active is true
    and a.state in ('active', 'scheduled')
    and a.starts_at <= now()
    and (a.ends_at is null or a.ends_at > now())
    and (a.all_houses is true or p_project_id = any(a.project_ids))
    and exists (
      select 1 from public.home_beacon_projects as p
      where p.id = p_project_id and p.owner_id = a.owner_id
    )
  order by a.created_at desc
  limit 20;
$function$;

revoke all on function public.home_beacon_client_heartbeat(uuid, text) from public;
revoke all on function public.home_beacon_public_config(uuid) from public;
revoke all on function public.home_beacon_public_directory(uuid) from public;
revoke all on function public.home_beacon_submit_feedback(uuid, text, text, text) from public;
revoke all on function public.home_beacon_public_feed(uuid) from public;

grant execute on function public.home_beacon_client_heartbeat(uuid, text) to anon, authenticated;
grant execute on function public.home_beacon_public_config(uuid) to anon, authenticated;
grant execute on function public.home_beacon_public_directory(uuid) to anon, authenticated;
grant execute on function public.home_beacon_submit_feedback(uuid, text, text, text) to anon, authenticated;
grant execute on function public.home_beacon_public_feed(uuid) to anon, authenticated;
