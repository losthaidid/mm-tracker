-- One private, unguessable topic per presenter pairing, scoped to the signed-in account.
create policy workhub_process_remote_receive on realtime.messages for select to authenticated
using (
  extension = 'broadcast'
  and (select realtime.topic()) ~ ('^workhub-process:' || (select auth.uid())::text || ':[a-f0-9-]{36}$')
  and exists (select 1 from public.workhub_members m where m.user_id = (select auth.uid())
    and workhub_private.allowed(m.role, m.status, m.permissions, 'processhub', 'view'))
);

create policy workhub_process_remote_send on realtime.messages for insert to authenticated
with check (
  extension = 'broadcast'
  and (select realtime.topic()) ~ ('^workhub-process:' || (select auth.uid())::text || ':[a-f0-9-]{36}$')
  and exists (select 1 from public.workhub_members m where m.user_id = (select auth.uid())
    and workhub_private.allowed(m.role, m.status, m.permissions, 'processhub', 'view'))
);

-- Compare the board revision before an atomic multi-object transformation.
create function workhub_private.draw_board_batch(p_revision bigint, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  board workhub_private.draw_boards%rowtype;
  next_objects jsonb;
  applicable boolean;
begin
  if actor is null or not workhub_private.may_draw() then
    raise exception 'Draw Board access is required.' using errcode = '42501';
  end if;
  if p_revision is null or jsonb_typeof(p_changes) is distinct from 'object'
     or octet_length(p_changes::text) > 950000 then
    raise exception 'Invalid board edit.' using errcode = '22023';
  end if;
  if not exists (select 1 from jsonb_each(p_changes))
     or exists (
      select 1 from jsonb_each(p_changes) as item(id, data)
        where id !~ '^[a-f0-9-]{36}$'
          or (data <> 'null'::jsonb and (
            jsonb_typeof(data) is distinct from 'object'
            or octet_length(data::text) > 95000
            or coalesce(data->>'kind', '') not in ('stroke', 'ink', 'line', 'polygon', 'ellipse', 'text')
          ))
     ) then
    raise exception 'Invalid board edit.' using errcode = '22023';
  end if;

  select * into board from workhub_private.draw_boards where user_id = actor for update;
  if not found then
    return jsonb_build_object('revision', 0, 'objects', '[]'::jsonb, 'applied', false);
  end if;

  applicable := board.revision = p_revision and not exists (
    select 1 from jsonb_object_keys(p_changes) as changed(id)
    where not exists (
      select 1 from jsonb_array_elements(board.objects) as item(value)
      where item.value->>'id' = changed.id
    )
  );
  if not applicable then
    return jsonb_build_object('revision', board.revision, 'objects', board.objects, 'applied', false);
  end if;

  select coalesce(jsonb_agg(
    case when p_changes ? (value->>'id')
      then jsonb_set(value, '{data}', p_changes->(value->>'id')) else value end
    order by n), '[]'::jsonb)
  into next_objects from jsonb_array_elements(board.objects) with ordinality as item(value, n)
  where p_changes->(value->>'id') is distinct from 'null'::jsonb;
  if octet_length(next_objects::text) > 950000 then
    raise exception 'The board is full.' using errcode = '54000';
  end if;
  if next_objects is distinct from board.objects then
    update workhub_private.draw_boards set revision = revision + 1, objects = next_objects
      where user_id = actor returning * into board;
  end if;
  return jsonb_build_object('revision', board.revision, 'objects', board.objects, 'applied', true);
end;
$$;
revoke all on function workhub_private.draw_board_batch(bigint, jsonb) from public, anon;
grant execute on function workhub_private.draw_board_batch(bigint, jsonb) to authenticated;

create function public.workhub_draw_board_batch(p_revision bigint, p_changes jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select workhub_private.draw_board_batch(p_revision, p_changes);
$$;
revoke all on function public.workhub_draw_board_batch(bigint, jsonb) from public, anon;
grant execute on function public.workhub_draw_board_batch(bigint, jsonb) to authenticated;
