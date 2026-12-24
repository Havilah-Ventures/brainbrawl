-- Question types (ADR-0037, PR A): each type's rules are checks on the table, and rooms, solo and
-- the Daily keep drawing four-answer questions only until the game learns the others (PR B).
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(28);

select col_default_is('public', 'questions', 'type', 'choice'::text, 'A question is four answers unless it says otherwise');
select is((select count(*)::int from public.questions where type <> 'choice'), 0, 'Every seeded question is four answers');

-- One insert per case: the shared columns, then what each type adds.
create function pg_temp.q(p_ref text, p_type text, p_options text[], p_correct smallint,
  p_extra jsonb default '{}') returns void language sql as $$
  insert into public.questions (ref, category_id, text, options, correct_index, explanation, source_url,
    source_quote, difficulty_declared, age_rating, status, approved_at, type, answer_value, unit, decimals,
    alt_answer, asset_path, asset_alt, asset_licence, clip_ms)
  values (p_ref, 'general', 'A question of the new kind?', p_options, p_correct, 'Because.', 'https://example.org',
    'Quote.', 'medium', 'all', 'approved', now(), p_type,
    (p_extra ->> 'answer')::numeric, p_extra ->> 'unit', (p_extra ->> 'decimals')::smallint,
    p_extra ->> 'alt', p_extra ->> 'path', p_extra ->> 'assetAlt', p_extra ->> 'licence',
    (p_extra ->> 'clipMs')::int);
$$;
create sequence pg_temp.refs start 9000;
create function pg_temp.adds(p_type text, p_options text[], p_correct smallint, p_extra jsonb default '{}')
returns text language sql as $$
  select format('select pg_temp.q(%L, %L, %L::text[], %s::smallint, %L::jsonb)',
    'gen-' || nextval('pg_temp.refs'), p_type, p_options,
    coalesce(p_correct::text, 'null'), p_extra);
$$;

-- ── True or false ────────────────────────────────────────────────────────────
select lives_ok(pg_temp.adds('trueFalse', '{True,False}', 1::smallint), 'True or false: two options and a key of 0 or 1');
select throws_ok(pg_temp.adds('trueFalse', '{True,False,Maybe,No}', 1::smallint), '23514', null, 'True or false has two options, not four');
select throws_ok(pg_temp.adds('trueFalse', '{True,False}', 2::smallint), '23514', null, 'Its key is 0 or 1');

-- ── Closest number ───────────────────────────────────────────────────────────
select lives_ok(pg_temp.adds('closest', '{}', null, '{"answer": 5895, "unit": "m", "decimals": 0, "alt": "19,341 ft"}'),
  'Closest number: no options, no key, an answer, a unit and its decimals');
select lives_ok(pg_temp.adds('closest', '{}', null, '{"answer": 3.14, "unit": "x", "decimals": 2}'),
  'A decimal answer allows that many places');
select throws_ok(pg_temp.adds('closest', '{}', null, '{"answer": 3.14159, "unit": "x", "decimals": 2}'), '23514', null,
  'The answer has no more places than a guess may');
select throws_ok(pg_temp.adds('closest', '{}', 0::smallint, '{"answer": 1, "unit": "m", "decimals": 0}'), '23514', null,
  'Closest number has no option key');
select throws_ok(pg_temp.adds('closest', '{A,B,C,D}', null, '{"answer": 1, "unit": "m", "decimals": 0}'), '23514', null,
  'nor options');
select throws_ok(pg_temp.adds('closest', '{}', null, '{"unit": "m", "decimals": 0}'), '23514', null, 'It needs its answer');
select throws_ok(pg_temp.adds('closest', '{}', null, '{"answer": 1, "decimals": 0}'), '23514', null, 'and its unit');
select throws_ok(pg_temp.adds('choice', '{A,B,C,D}', 0::smallint, '{"answer": 1, "unit": "m", "decimals": 0}'), '23514', null,
  'Only closest number has a number answer');

-- ── Picture and sound ────────────────────────────────────────────────────────
select lives_ok(pg_temp.adds('picture', '{A,B,C,D}', 2::smallint, jsonb_build_object(
    'path', 'pictures/' || md5('a') || '.webp', 'assetAlt', 'A coat of brown patches on cream.', 'licence', 'Our own')),
  'Picture: four answers, a file, alt text and a licence');
select throws_ok(pg_temp.adds('picture', '{A,B,C,D}', 2::smallint, jsonb_build_object(
    'path', 'pictures/' || md5('b') || '.webp', 'licence', 'Our own')), '23514', null, 'A picture needs its alt text');
select throws_ok(pg_temp.adds('picture', '{A,B,C,D}', 2::smallint, jsonb_build_object(
    'path', 'pictures/giraffe.webp', 'assetAlt', 'A coat of brown patches on cream.', 'licence', 'Our own')), '23514', null,
  'A file name never gives the answer away');
select throws_ok(pg_temp.adds('picture', '{A,B,C,D}', 2::smallint, jsonb_build_object(
    'path', 'sounds/' || md5('c') || '.mp3', 'assetAlt', 'A coat of brown patches on cream.', 'licence', 'Our own')), '23514', null,
  'A picture is in pictures/');
select lives_ok(pg_temp.adds('sound', '{A,B,C,D}', 0::smallint, jsonb_build_object(
    'path', 'sounds/' || md5('d') || '.mp3', 'assetAlt', 'A plucked string, bright and buzzing.', 'licence', 'Our own',
    'clipMs', 8000)),
  'Sound: a file, its description, a licence and its length');
select throws_ok(pg_temp.adds('sound', '{A,B,C,D}', 0::smallint, jsonb_build_object(
    'path', 'sounds/' || md5('e') || '.mp3', 'assetAlt', 'A plucked string, bright and buzzing.', 'licence', 'Our own',
    'clipMs', 12000)), '23514', null, 'A clip is at most 10 seconds');
select throws_ok(pg_temp.adds('choice', '{A,B,C,D}', 0::smallint, jsonb_build_object('assetAlt', 'Nothing to describe here.')),
  '23514', null, 'Four answers has no file');
select throws_ok(pg_temp.adds('choice', '{A,B,C}', 0::smallint), '23514', null, 'Four answers still has four');

-- ── The draws stay four answers ──────────────────────────────────────────────
select pg_temp.new_user() as u_host \gset
select pg_temp.new_room('TYPES7', :'u_host') as room \gset
update public.rooms set settings = settings || '{"categories": ["general"]}' where id = :'room';
select is((select count(*)::int from jsonb_array_elements(public.load_game_start(:'u_host', :'room') -> 'candidates') c
           join public.questions q on q.id = (c ->> 'id')::uuid where q.type <> 'choice'), 0,
  'A room draws only four-answer questions until ROUNDS');
select ok((select count(*) from jsonb_array_elements(public.load_game_start(:'u_host', :'room') -> 'candidates')) > 0,
  'and still draws them');
select is((select count(*)::int from jsonb_array_elements(public.daily_mix_candidates()) c
           join public.questions q on q.id = (c ->> 'id')::uuid where q.type <> 'choice'), 0,
  'A Daily mix draws only four-answer questions');

-- ── The Daily refuses any other kind (ADR-0024) ──────────────────────────────
insert into public.daily_puzzles (date, source, theme) values ('2030-01-01', 'written', 'Types');
select throws_ok(format($$ insert into public.daily_questions (date, position, question_id, option_order)
  values ('2030-01-01', 1, %L, '{0,1,2,3}') $$, (select id from public.questions where type = 'trueFalse' limit 1)),
  '22023', 'daily.mix.invalid', 'A Daily can''t carry true or false');
select throws_ok(format($$ insert into public.daily_questions (date, position, question_id, option_order)
  values ('2030-01-01', 1, %L, '{0,1,2,3}') $$, (select id from public.questions where type = 'picture' limit 1)),
  '22023', 'daily.mix.invalid', 'nor a picture');
select lives_ok(format($$ insert into public.daily_questions (date, position, question_id, option_order)
  values ('2030-01-01', 1, %L, '{0,1,2,3}') $$,
  (select id from public.questions where type = 'choice' and status = 'approved' order by ref limit 1)),
  'Four answers goes in as always');
select throws_ok(format($$ update public.daily_questions set question_id = %L where date = '2030-01-01' $$,
  (select id from public.questions where type = 'closest' limit 1)),
  '22023', 'daily.mix.invalid', 'and a question can''t be swapped for another kind');

select * from finish();
rollback;
