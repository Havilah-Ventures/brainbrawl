-- Written Dailies from the seed (ADR-0024), and the theme for a challenge's preview.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

\ir fixtures/game.psql

-- Every written Daily the seed scheduled is whole: seven questions, each with its Go deeper fact,
-- family-safe and never a faith question.
select is((select count(*)::int from public.daily_puzzles p
           where p.source = 'written'
             and (select count(*) from public.daily_questions dq where dq.date = p.date) <> 7),
  0, 'Every written Daily has seven questions');
select is((select count(*)::int from public.daily_questions dq
           join public.daily_puzzles p on p.date = dq.date and p.source = 'written'
           join public.questions q on q.id = dq.question_id
           where q.deeper is null or q.age_rating <> 'all' or q.category_id = 'faith'
              or q.status <> 'approved'),
  0, 'Each has its Go deeper fact, is family-safe, approved and never about one faith');

-- The theme, for the preview image only, by the server only.
delete from public.daily_attempts;
delete from public.daily_puzzles;
insert into public.daily_puzzles (date, source, theme) values ('2030-05-01', 'written', 'Light');
insert into public.daily_puzzles (date, source) values ('2030-05-02', 'mix');
select is(public.daily_theme('2030-05-01'), 'Light', 'A written Daily gives its theme');
select is(public.daily_theme('2030-05-02'), null, 'A classic mix has none');
select is(public.daily_theme('2030-05-03'), null, 'Nor does a date with no Daily');
select ok(not has_function_privilege('anon', 'public.daily_theme(date)', 'execute'),
  'Only the server reads it');

select * from finish();
rollback;
