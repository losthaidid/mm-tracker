-- Keep the existing RPC and grants compatible with open boards.
create or replace function workhub_private.draw_board(p_revision bigint, p_id uuid, p_object jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  board workhub_private.draw_boards%rowtype;
  item jsonb;
  position integer;
  next_objects jsonb;
  applied boolean := true;
begin
  if actor is null or not workhub_private.may_draw() then
    raise exception 'Draw Board access is required.' using errcode = '42501';
  end if;
  if p_id is null and p_object is null then
    select * into board from workhub_private.draw_boards where user_id = actor;
    if coalesce(board.revision, 0) = p_revision then return null; end if;
    return jsonb_build_object('revision', coalesce(board.revision, 0), 'objects', coalesce(board.objects, '[]'));
  end if;

  if p_id is null and (p_revision is null or p_object is distinct from '{"clear": true}'::jsonb) then
    raise exception 'A board revision is required to clear the board.' using errcode = '22023';
  end if;
  if p_id is not null and p_object is not null and (
    jsonb_typeof(p_object) <> 'object'
    or octet_length(p_object::text) > 95000
    or coalesce(p_object->>'kind', '') not in ('stroke', 'ink', 'line', 'polygon', 'ellipse', 'text')
  ) then
    raise exception 'The board object is invalid or too large.' using errcode = '22023';
  end if;
  insert into workhub_private.draw_boards (user_id) values (actor) on conflict (user_id) do nothing;
  select * into strict board from workhub_private.draw_boards where user_id = actor for update;

  if p_id is null then
    -- Compare the exact board the user confirmed. A delayed retry cannot erase a newer edit.
    applied := board.revision = p_revision;
    next_objects := case when applied then '[]'::jsonb else board.objects end;
  else
    -- A revision on an object edit requires that the original object still exists.
    select (ord - 1)::integer into position
      from jsonb_array_elements(board.objects) with ordinality as row(value, ord)
      where row.value->>'id' = p_id::text;
    item := jsonb_build_object('id', p_id, 'data', p_object);
    if p_revision is not null and position is null then
      applied := false;
    end if;
    next_objects := case
      when not applied then board.objects
      when position is null and p_object is not null then board.objects || jsonb_build_array(item)
      when position is null then board.objects
      when p_object is null then board.objects - position
      else jsonb_set(board.objects, array[position::text], item)
    end;
  end if;
  if next_objects is distinct from board.objects then
    if jsonb_array_length(next_objects) > 600 or octet_length(next_objects::text) > 950000 then
      raise exception 'The board is full. Undo a recent object before adding more.' using errcode = '54000';
    end if;
    update workhub_private.draw_boards set revision = revision + 1, objects = next_objects
      where user_id = actor returning * into board;
  end if;
  return jsonb_build_object('revision', board.revision, 'objects', board.objects)
    || case when applied then '{}'::jsonb else '{"applied": false}'::jsonb end;
end;
$$;
