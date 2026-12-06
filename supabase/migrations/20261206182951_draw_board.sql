-- One persistent board per WorkHub account. Only the guarded RPC can change it.
create table workhub_private.draw_boards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0,
  objects jsonb not null default '[]'::jsonb,
  check (jsonb_typeof(objects) = 'array' and jsonb_array_length(objects) <= 600),
  check (octet_length(objects::text) <= 950000)
);
alter table workhub_private.draw_boards enable row level security;
revoke all on workhub_private.draw_boards from public, anon, authenticated;

create function workhub_private.may_draw()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.workhub_members m
    where m.user_id = (select auth.uid())
      and workhub_private.allowed(m.role, m.status, m.permissions, 'studio', 'run')
  );
$$;
revoke all on function workhub_private.may_draw() from public, anon;
grant execute on function workhub_private.may_draw() to authenticated;

-- Broadcast is transient and restricted to the current user's private topic.
create policy workhub_draw_board_receive on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'workhub-draw:' || (select auth.uid())::text
    and (select workhub_private.may_draw()));
create policy workhub_draw_board_send on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and (select realtime.topic()) = 'workhub-draw:' || (select auth.uid())::text
    and (select workhub_private.may_draw()));

create function workhub_private.draw_board(p_revision bigint, p_id uuid, p_object jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  board workhub_private.draw_boards%rowtype;
  item jsonb;
  position integer;
  next_objects jsonb;
begin
  if actor is null or not workhub_private.may_draw() then
    raise exception 'Draw Board access is required.' using errcode = '42501';
  end if;
  if p_id is null then
    select * into board from workhub_private.draw_boards where user_id = actor;
    if coalesce(board.revision, 0) = p_revision then return null; end if;
    return jsonb_build_object('revision', coalesce(board.revision, 0), 'objects', coalesce(board.objects, '[]'));
  end if;

  if p_object is not null and (
    jsonb_typeof(p_object) <> 'object'
    or octet_length(p_object::text) > 95000
    or coalesce(p_object->>'kind', '') not in ('stroke', 'ink', 'line', 'polygon', 'ellipse', 'text')
  ) then
    raise exception 'The board object is invalid or too large.' using errcode = '22023';
  end if;
  insert into workhub_private.draw_boards (user_id) values (actor) on conflict (user_id) do nothing;
  select * into strict board from workhub_private.draw_boards where user_id = actor for update;

  select (ord - 1)::integer into position
    from jsonb_array_elements(board.objects) with ordinality as row(value, ord)
    where row.value->>'id' = p_id::text;
  item := jsonb_build_object('id', p_id, 'data', p_object);
  next_objects := case
    when position is null and p_object is not null then board.objects || jsonb_build_array(item)
    when position is null then board.objects
    when p_object is null then board.objects - position
    else jsonb_set(board.objects, array[position::text], item)
  end;
  if next_objects is distinct from board.objects then
    if jsonb_array_length(next_objects) > 600 or octet_length(next_objects::text) > 950000 then
      raise exception 'The board is full. Undo a recent object before adding more.' using errcode = '54000';
    end if;
    update workhub_private.draw_boards set revision = revision + 1, objects = next_objects
      where user_id = actor returning * into board;
  end if;
  return jsonb_build_object('revision', board.revision, 'objects', board.objects);
end;
$$;
revoke all on function workhub_private.draw_board(bigint, uuid, jsonb) from public, anon;
grant execute on function workhub_private.draw_board(bigint, uuid, jsonb) to authenticated;

create function public.workhub_draw_board(
  p_revision bigint default null, p_id uuid default null, p_object jsonb default null
)
returns jsonb language sql security invoker set search_path = '' as $$
  select workhub_private.draw_board(p_revision, p_id, p_object);
$$;
revoke all on function public.workhub_draw_board(bigint, uuid, jsonb) from public, anon;
grant execute on function public.workhub_draw_board(bigint, uuid, jsonb) to authenticated;
