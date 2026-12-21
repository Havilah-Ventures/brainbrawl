-- Phase A · B8 region tags (ADR-0026): each question says whether it is world knowledge
-- (`global`) or needs knowledge of particular countries (ISO codes) or world regions. The engine
-- keeps any one country or region to at most 1 in 10 questions in a game; seed:build keeps any
-- country to about 2% of a category. Existing questions are global until tagged.

alter table public.questions
  add column regions text[] not null default '{global}'
    check (
      cardinality(regions) >= 1
      and array_position(regions, null) is null
      and array_to_string(regions, ',') ~ '^(global|[A-Z]{2}|[a-z]+(-[a-z]+)*)(,([A-Z]{2}|[a-z]+(-[a-z]+)*))*$'
      and (not ('global' = any(regions)) or regions = '{global}')
    );

-- What the engine needs to plan a game, now with each question's regions.
create or replace function public.load_game_start(p_user_id uuid, p_room_id uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_room public.rooms;
  v_players uuid[];
begin
  select * into v_room from public.rooms where id = p_room_id;
  if (internal.host(p_room_id, p_user_id)).id is null then
    raise exception 'not_host' using errcode = '42501';
  end if;
  if v_room.status not in ('lobby', 'results') then
    raise exception 'already_running' using errcode = 'P0001';
  end if;
  v_players := array(select rp.id from public.room_players rp
                     where rp.room_id = p_room_id and internal.connected(rp) order by rp.joined_at);

  return jsonb_build_object(
    'settings', v_room.settings,
    'players', to_jsonb(v_players),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
               'ageRating', q.age_rating, 'regions', to_jsonb(q.regions),
               'lastSeenAt', internal.ms(seen.last_seen_at)) order by q.ref)
      from public.questions q
      left join lateral (
        select max(r.intro_at) as last_seen_at
        from public.rounds r
        join public.game_players gp on gp.game_id = r.game_id
        join public.room_players rp on rp.id = gp.player_id
        where r.question_id = q.id and r.status <> 'pending' and gp.first_round_no <= r.round_no
          and rp.user_id in (select me.user_id from public.room_players me where me.id = any(v_players))
      ) seen on true
      where q.status = 'approved'
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
    ), '[]'::jsonb)
  );
end
$$;
