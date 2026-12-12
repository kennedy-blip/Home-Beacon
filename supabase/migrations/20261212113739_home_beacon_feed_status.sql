-- Track successful public-feed reads separately from house heartbeats.
alter table public.home_beacon_projects
  add column if not exists last_feed_fetch_at timestamptz;

create or replace function public.home_beacon_public_feed(p_project_id uuid)
returns table (
  id uuid,
  title text,
  message text,
  kind text,
  starts_at timestamptz,
  ends_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  update public.home_beacon_projects
  set last_feed_fetch_at = now()
  where id = p_project_id;

  return query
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
end;
$function$;

revoke all on function public.home_beacon_public_feed(uuid) from public;
grant execute on function public.home_beacon_public_feed(uuid) to anon, authenticated;
