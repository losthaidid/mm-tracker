-- Apply the same record visibility rules to the new private collections.
update public.workhub_feature_catalog feature
set paths = feature.paths || array[addition.path]
from (values ('home', 'workhub.captureInbox'), ('knowledge', 'workhub.reviewCards')) addition(id, path)
where feature.id = addition.id and not (addition.path = any(feature.paths));
update public.workhub_feature_catalog
set paths = paths || array['workhub.passageComments']
where id = 'knowledge' and not ('workhub.passageComments' = any(paths));

-- One replaceable relay per signed-in account. Only the RPC can access it.
create table if not exists workhub_private.break_remotes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  session_id uuid not null,
  expires_at timestamptz not null,
  ends_at timestamptz not null,
  paused_at timestamptz,
  extensions integer not null default 0 check (extensions between 0 and 180),
  end_requested boolean not null default false
);
alter table workhub_private.break_remotes enable row level security;
revoke all on workhub_private.break_remotes from public, anon, authenticated;

create or replace function workhub_private.break_remote(
  p_action text,
  p_session uuid,
  p_ends_at timestamptz default null,
  p_paused_at timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  relay workhub_private.break_remotes%rowtype;
begin
  if actor is null or not exists (
    select 1 from public.workhub_members m
    where m.user_id = actor and workhub_private.allowed(
      m.role, m.status, m.permissions, 'presentation-break', 'run'
    )
  ) then
    raise exception 'Presentation Break access is required.' using errcode = '42501';
  end if;
  if p_session is null or p_action is null then
    raise exception 'Choose a break session.' using errcode = '22023';
  end if;
  if p_action in ('start', 'publish') and (
    p_ends_at is null or not isfinite(p_ends_at) or p_ends_at > now() + interval '3 hours 2 minutes'
    or (p_paused_at is not null and not isfinite(p_paused_at))
  ) then
    raise exception 'Invalid break countdown.' using errcode = '22023';
  end if;

  if p_action = 'start' then
    insert into workhub_private.break_remotes
      (user_id, session_id, expires_at, ends_at, paused_at)
    values (actor, p_session, now() + interval '4 hours', p_ends_at, p_paused_at)
    on conflict (user_id) do update
    set session_id = excluded.session_id, expires_at = excluded.expires_at,
        ends_at = excluded.ends_at, paused_at = excluded.paused_at, extensions = 0, end_requested = false
    where workhub_private.break_remotes.session_id <> excluded.session_id
    returning * into relay;
    if not found then
      select * into relay from workhub_private.break_remotes
      where user_id = actor and session_id = p_session and expires_at > now();
    end if;
  elsif p_action = 'publish' then
    update workhub_private.break_remotes
    set ends_at = p_ends_at, paused_at = p_paused_at
    where user_id = actor and session_id = p_session and expires_at > now()
    returning * into relay;
  elsif p_action = 'extend' then
    update workhub_private.break_remotes
    set extensions = extensions + 1
    where user_id = actor and session_id = p_session and expires_at > now()
      and not end_requested and extensions < 180
    returning * into relay;
  elsif p_action = 'end' then
    update workhub_private.break_remotes set end_requested = true
    where user_id = actor and session_id = p_session and expires_at > now()
    returning * into relay;
  elsif p_action = 'read' then
    select * into relay from workhub_private.break_remotes
    where user_id = actor and session_id = p_session and expires_at > now();
  elsif p_action = 'close' then
    -- Retain the short-lived session ID so a retried start request cannot reopen this break.
    update workhub_private.break_remotes set expires_at = now()
    where user_id = actor and session_id = p_session;
    return null;
  else
    raise exception 'Unknown presentation break action.' using errcode = '22023';
  end if;
  if relay.session_id is null then return null; end if;
  return jsonb_build_object(
    'end', relay.ends_at, 'paused', relay.paused_at,
    'extensions', relay.extensions, 'endRequested', relay.end_requested
  );
end;
$$;
revoke all on function workhub_private.break_remote(text, uuid, timestamptz, timestamptz) from public, anon;
grant execute on function workhub_private.break_remote(text, uuid, timestamptz, timestamptz) to authenticated;

create or replace function public.workhub_break_remote(
  p_action text,
  p_session uuid,
  p_ends_at timestamptz default null,
  p_paused_at timestamptz default null
) returns jsonb
language sql security invoker set search_path = '' as $$
  select workhub_private.break_remote(p_action, p_session, p_ends_at, p_paused_at);
$$;
revoke all on function public.workhub_break_remote(text, uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.workhub_break_remote(text, uuid, timestamptz, timestamptz) to authenticated;
