-- Retain visitor-provided sender identity so feedback is distinguishable from
-- the house that received it. Existing rows remain anonymous and are preserved.
alter table public.home_beacon_feedback
  add column if not exists sender_name text
    check (sender_name is null or char_length(sender_name) <= 80);

-- New clients send five explicit arguments. Keep the original four-argument
-- signature below as a compatibility shim for already-installed older clients.
create or replace function public.home_beacon_submit_feedback(
  p_project_id uuid,
  p_category text,
  p_message text,
  p_sender_name text,
  p_website text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner_id uuid;
  v_sender_name text := nullif(left(trim(coalesce(p_sender_name, '')), 80), '');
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

  insert into public.home_beacon_feedback (owner_id, project_id, category, message, sender_name)
  values (v_owner_id, p_project_id, p_category, trim(p_message), v_sender_name);

  return true;
end;
$function$;

-- Backward-compatible implementation for clients installed before the sender
-- field existed. Older installs continue to submit feedback without a name.
create or replace function public.home_beacon_submit_feedback(
  p_project_id uuid,
  p_category text,
  p_message text,
  p_website text default ''
)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select public.home_beacon_submit_feedback(
    p_project_id, p_category, p_message, null::text, p_website
  );
$function$;

revoke all on function public.home_beacon_submit_feedback(uuid, text, text, text, text) from public;
revoke all on function public.home_beacon_submit_feedback(uuid, text, text, text) from public;
grant execute on function public.home_beacon_submit_feedback(uuid, text, text, text, text) to anon, authenticated;
grant execute on function public.home_beacon_submit_feedback(uuid, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
