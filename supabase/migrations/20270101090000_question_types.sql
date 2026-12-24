-- ADR-0037, PR A: the question bank learns the new round types. A question is four answers (as
-- every question is today), true or false, closest number, picture or sound. The rules of each
-- type are checks on the table, so a bad row can't load.
--
-- Nothing plays the new types yet: rooms, solo and the Daily keep drawing four-answer questions
-- only, and the Daily refuses any other kind at the table (ADR-0024). The game learns them in
-- PR B, behind the ROUNDS switch.

alter table public.questions
  add column type          text not null default 'choice'
                           check (type in ('choice', 'trueFalse', 'closest', 'picture', 'sound')),
  -- closest number: the answer, its unit, how many decimal places a guess may have, and the
  -- answer in a second unit where it matters ("19,341 ft"), shown at the reveal
  add column answer_value  numeric,
  add column unit          text check (char_length(unit) between 1 and 12),
  add column decimals      smallint check (decimals between 0 and 3),
  add column alt_answer    text check (char_length(alt_answer) between 1 and 40),
  -- picture and sound: the file in the question-assets bucket, under a random name that never
  -- gives the answer away; the alt text or the sound's description, read with the question; the
  -- licence (ADR-0010); and a sound's length, added to the clock
  add column asset_path    text check (asset_path ~ '^(pictures/[0-9a-f]{32}\.webp|sounds/[0-9a-f]{32}\.(mp3|m4a))$'),
  add column asset_alt     text check (char_length(asset_alt) between 10 and 250),
  add column asset_licence text check (char_length(asset_licence) between 2 and 200),
  add column clip_ms       integer check (clip_ms between 1000 and 10000);

-- Options and the key now depend on the type.
alter table public.questions drop constraint questions_options_check;
alter table public.questions drop constraint questions_correct_index_check;
alter table public.questions alter column correct_index drop not null;

alter table public.questions
  add constraint questions_options_by_type check (
    array_position(options, null) is null and case type
      when 'trueFalse' then cardinality(options) = 2 and correct_index between 0 and 1
      when 'closest'   then cardinality(options) = 0 and correct_index is null
      else                  cardinality(options) = 4 and correct_index between 0 and 3
    end
  ),
  add constraint questions_number_by_type check (
    case type
      when 'closest' then answer_value is not null and unit is not null and decimals is not null
                          and answer_value = round(answer_value, decimals)
      else answer_value is null and unit is null and decimals is null and alt_answer is null
    end
  ),
  add constraint questions_asset_by_type check (
    case type
      when 'picture' then asset_path like 'pictures/%' and asset_alt is not null
                          and asset_licence is not null and clip_ms is null
      when 'sound'   then asset_path like 'sounds/%' and asset_alt is not null
                          and asset_licence is not null and clip_ms is not null
      else asset_path is null and asset_alt is null and asset_licence is null and clip_ms is null
    end
  );

comment on column public.questions.type is
  'ADR-0037: choice (four answers), trueFalse, closest, picture or sound.';
comment on column public.questions.answer_value is
  'Closest number only: the answer. Never sent to a client before the round closes.';

-- ── The Daily stays four answers (ADR-0024) ──────────────────────────────────
-- Mixes are drawn from four-answer questions only, and the table itself refuses any other kind,
-- so neither a mix nor a written Daily can carry one.
create function internal.daily_question_is_choice() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select q.type from public.questions q where q.id = new.question_id) <> 'choice' then
    raise exception 'daily.mix.invalid' using errcode = '22023',
      detail = 'A Daily has four-answer questions only (ADR-0024)';
  end if;
  return new;
end
$$;

create trigger daily_questions_choice_only
  before insert or update of question_id on public.daily_questions
  for each row execute function internal.daily_question_is_choice();

create or replace function public.daily_mix_candidates() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'categoryId', q.category_id, 'difficulty', q.difficulty_declared,
           'ageRating', q.age_rating, 'regions', to_jsonb(q.regions),
           'answered', coalesce(st.shown, 0), 'correct', coalesce(st.correct, 0))
         order by q.ref), '[]'::jsonb)
  from public.questions q
  left join internal.question_totals st on st.question_id = q.id
  where q.status = 'approved' and q.age_rating = 'all' and q.category_id <> 'faith'
    and q.type = 'choice'
    and not exists (select 1 from public.daily_questions dq where dq.question_id = q.id)
    and not internal.question_held(q.id)
$$;

-- ── Rooms and solo draw four answers until PR B (ADR-0037) ────────────────────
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
               'lastSeenAt', internal.ms(seen.last_seen_at),
               'answered', coalesce(st.shown, 0), 'correct', coalesce(st.correct, 0)) order by q.ref)
      from public.questions q
      left join internal.question_totals st on st.question_id = q.id
      left join lateral (
        select max(r.intro_at) as last_seen_at
        from public.rounds r
        join public.game_players gp on gp.game_id = r.game_id
        join public.room_players rp on rp.id = gp.player_id
        where r.question_id = q.id and r.status <> 'pending' and gp.first_round_no <= r.round_no
          and rp.user_id in (select me.user_id from public.room_players me where me.id = any(v_players))
      ) seen on true
      where q.status = 'approved'
        and q.type = 'choice'
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
        and not exists (select 1 from public.daily_questions dq
                        where dq.question_id = q.id and not internal.daily_over(dq.date))
        and not internal.question_held(q.id)
    ), '[]'::jsonb)
  );
end
$$;
