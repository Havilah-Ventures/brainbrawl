-- Region tags on questions (ADR-0026, Phase A B8): a checked column, global by default, passed to
-- the engine when a game starts so it can keep each country and region to 1 in 10.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(8);

select col_default_is('public', 'questions', 'regions', '{global}'::text[], 'Questions are global until tagged');
select is((select count(*)::int from public.questions where regions is null or cardinality(regions) = 0), 0,
  'Every seeded question has its regions');

select id as q from public.questions where status = 'approved' order by ref limit 1 \gset
select lives_ok(format($$ update public.questions set regions = '{NG,GH}' where id = %L $$, :'q'), 'Countries are accepted');
select lives_ok(format($$ update public.questions set regions = '{africa}' where id = %L $$, :'q'), 'and regions');
select throws_ok(format($$ update public.questions set regions = '{global,NG}' where id = %L $$, :'q'), '23514', null,
  '"global" stands alone');
select throws_ok(format($$ update public.questions set regions = '{}' where id = %L $$, :'q'), '23514', null,
  'A question needs at least one tag');
select throws_ok(format($$ update public.questions set regions = '{Nigeria}' where id = %L $$, :'q'), '23514', null,
  'Tags are codes, not names');

update public.questions set regions = '{JP}' where id = :'q';
select pg_temp.new_user() as u_host \gset
select pg_temp.new_room('RGNS22', :'u_host') as room \gset
update public.rooms set settings = settings || jsonb_build_object('categories',
  jsonb_build_array((select category_id from public.questions where id = :'q'))) where id = :'room';
select is((select c -> 'regions' from jsonb_array_elements(public.load_game_start(:'u_host', :'room') -> 'candidates') c
           where c ->> 'id' = :'q'),
  '["JP"]'::jsonb, 'A game''s candidate questions carry their regions to the engine');

select * from finish();
rollback;
