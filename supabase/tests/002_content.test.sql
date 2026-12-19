-- The question bank: the seed loads, and the table's constraints hold what the seed schema promises.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select results_eq(
  'select id from public.categories order by sort',
  $$ values ('general'), ('sports'), ('music'), ('movies-tv'), ('science'), ('geography'), ('history'), ('fun-weird'),
            ('faith'), ('civics'), ('tech') $$,
  'The eleven categories are seeded in order'
);
select is_empty(
  $$ select c.id from public.categories c
     where not exists (select 1 from public.questions q where q.category_id = c.id and q.status = 'approved') $$,
  'Every category has approved questions'
);
select is_empty(
  $$ select ref from public.questions where status = 'approved' and approved_at is null $$,
  'Every approved question has an approval time'
);
select is_empty(
  $$ select ref from public.questions
     where (select count(distinct lower(o)) from unnest(options) o) <> 4 $$,
  'Every question has four different options'
);

-- Constraint checks, using a valid row with one field broken at a time.
create function pg_temp.q(
  ref text default 'zz-0001', options text[] default array['a', 'b', 'c', 'd'], correct smallint default 0,
  url text default 'https://example.org', status text default 'draft', approved timestamptz default null,
  difficulty text default 'easy', category text default 'general'
) returns void language sql as $$
  insert into public.questions (ref, category_id, text, options, correct_index, explanation,
    source_url, source_quote, difficulty_declared, age_rating, status, approved_at)
  values (ref, category, 'A perfectly fine question?', options, correct, 'Because.', url, 'Quote.',
    difficulty, 'all', status, approved)
$$;

select lives_ok($$ select pg_temp.q() $$, 'A valid draft question inserts');
select throws_ok($$ select pg_temp.q(ref => 'zz-0001') $$, '23505', null, 'Refs are unique');
select throws_ok($$ select pg_temp.q(ref => 'ZZ1') $$, '23514', null, 'A malformed ref is refused');
select throws_ok($$ select pg_temp.q(ref => 'zz-0002', options => array['a', 'b', 'c']) $$, '23514', null,
  'Three options are refused');
select throws_ok($$ select pg_temp.q(ref => 'zz-0003', correct => 4::smallint) $$, '23514', null,
  'correct_index outside 0–3 is refused');
select throws_ok($$ select pg_temp.q(ref => 'zz-0004', url => 'http://example.org') $$, '23514', null,
  'A non-https source is refused');
select throws_ok($$ select pg_temp.q(ref => 'zz-0005', status => 'approved') $$, '23514', null,
  'Approved without an approval time is refused');
select throws_ok($$ select pg_temp.q(ref => 'zz-0006', category => 'cooking') $$, '23503', null,
  'An unknown category is refused');

select * from finish();
rollback;
