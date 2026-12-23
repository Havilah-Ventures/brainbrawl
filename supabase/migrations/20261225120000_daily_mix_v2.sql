-- Build 1 · one question per category in a classic mix (ADR-0034, narrowed by ADR-0041 to mixes;
-- written Dailies keep their theme). The engine's daily@v2 decides the mix; the database records
-- the ruleset version it was made with and, as a second line of defence, refuses a v2 mix with
-- two questions from one category.

drop function public.daily_schedule_mix(date, jsonb);

create function public.daily_schedule_mix(p_date date, p_rounds jsonb, p_ruleset_version smallint)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) <> 7
     or p_ruleset_version is null or p_ruleset_version < 1 then
    raise exception 'daily.mix.invalid' using errcode = '22023';
  end if;
  insert into public.daily_puzzles (date, source, ruleset_version) values (p_date, 'mix', p_ruleset_version)
  on conflict (date) do nothing;
  if not found then return false; end if;

  insert into public.daily_questions (date, position, question_id, option_order)
  select p_date, (r ->> 'position')::smallint, (r ->> 'questionId')::uuid,
         array(select jsonb_array_elements_text(r -> 'optionOrder')::smallint)
  from jsonb_array_elements(p_rounds) r;
  if exists (select 1 from public.daily_questions dq join public.questions q on q.id = dq.question_id
             where dq.date = p_date and (q.status <> 'approved' or q.age_rating <> 'all')) then
    raise exception 'daily.mix.invalid' using errcode = '22023';
  end if;
  if p_ruleset_version >= 2 and exists (
       select 1 from public.daily_questions dq join public.questions q on q.id = dq.question_id
       where dq.date = p_date group by q.category_id having count(*) > 1) then
    raise exception 'daily.mix.invalid' using errcode = '22023';
  end if;
  return true;
end
$$;

revoke all on function public.daily_schedule_mix(date, jsonb, smallint) from public, anon, authenticated;
grant execute on function public.daily_schedule_mix(date, jsonb, smallint) to service_role;
