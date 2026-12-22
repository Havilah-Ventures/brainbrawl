-- Phase B · Daily Home: the player count and yesterday's stumper (ADR-0024, ADR-0025, design
-- guide §16 D1). Design: docs/tech/04-data-model.md#the-daily. Server only, like every Daily
-- function.

-- For a player whose day is p_date:
-- - players: how many have finished today's Daily of that date (first attempts, not catch-ups).
--   The server shows it only from 500 (daily@v1 playerCountMin), so it's never faked.
-- - stumper: question 7 of the latest Daily before p_date (yesterday, or the day before) that has
--   ended everywhere, even at UTC−12, so its answer can't spoil anyone's day or the world stats;
--   and only once it has 50 first answers. Its options come in the order everyone saw that day.
create function public.daily_home_extras(p_date date) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_date date;
  v_stumper jsonb;
begin
  select max(p.date) into v_date
  from public.daily_puzzles p
  where p.date between p_date - 2 and p_date - 1 and internal.daily_over(p.date);

  if v_date is not null then
    select jsonb_build_object(
             'date', dq.date,
             'text', q.text,
             'options', to_jsonb(array(
               select q.options[o + 1] from unnest(dq.option_order) with ordinality t(o, n) order by n)),
             'explanation', q.explanation,
             'deeper', q.deeper,
             'world', w.counts)
      into v_stumper
    from public.daily_questions dq
    join public.questions q on q.id = dq.question_id
    cross join lateral (select internal.world_counts(q.id, 'daily', dq.option_order) as counts) w
    where dq.date = v_date and dq.position = 7 and w.counts is not null;
  end if;

  return jsonb_build_object(
    'players', (select count(*) from public.daily_attempts a
                where a.date = p_date and a.kind = 'today' and a.status = 'finished'),
    'stumper', v_stumper);
end
$$;

revoke all on function public.daily_home_extras(date) from public, anon, authenticated;
grant execute on function public.daily_home_extras(date) to service_role;
