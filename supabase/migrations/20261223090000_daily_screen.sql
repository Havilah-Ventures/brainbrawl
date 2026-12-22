-- Phase B · the /daily screen's reads and its two phone-fired events (ADR-0024, ADR-0025).
-- Design: docs/tech/04-data-model.md#the-daily. Server only, like every Daily function.

-- One date for one player: the Daily, if it exists, and their attempt at it, if any.
create function public.daily_load_day(p_user_id uuid, p_date date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'puzzle', (select jsonb_build_object('theme', p.theme, 'source', p.source,
                                         'questions', (select count(*) from public.daily_questions dq
                                                       where dq.date = p.date))
               from public.daily_puzzles p where p.date = p_date),
    'attempt', (select internal.daily_attempt_json(v) from public.daily_attempts v
                where v.user_id = p_user_id and v.date = p_date))
$$;

-- One attempt of the player's own, as the phone may see it.
-- Volatile, not stable: daily_own_attempt locks the row, which a read-only call can't.
create function public.daily_load_attempt(p_user_id uuid, p_attempt_id uuid) returns jsonb
language sql volatile security definer set search_path = ''
as $$
  select internal.daily_attempt_json(internal.daily_own_attempt(p_user_id, p_attempt_id))
$$;

-- A finished attempt's questions, for the result screen and "3 things you learned": each
-- question's text, right answer, explanation and longer fact, and the world's counts. Only once
-- the attempt is finished, so nothing reaches the phone early (ADR-0004).
create function public.daily_review(p_user_id uuid, p_attempt_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  if v.status <> 'finished' then
    raise exception 'daily.notFinished' using errcode = 'P0001';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'position', dq.position,
             'questionId', q.id,
             'text', q.text,
             'answer', q.options[q.correct_index + 1],
             'explanation', q.explanation,
             'deeper', q.deeper,
             'world', internal.world_counts(q.id, 'daily', dq.option_order))
           order by dq.position)
    from public.daily_questions dq join public.questions q on q.id = dq.question_id
    where dq.date = v.date), '[]'::jsonb);
end
$$;

-- The two Daily events the phone causes without a write of its own: opening Go deeper on a
-- scored question, and saving a fact from a finished attempt (ADR-0025). Only for the player's
-- own attempt, and only once the answer is known, so it can't probe anything.
create function public.daily_note(p_user_id uuid, p_attempt_id uuid, p_type text, p_position int)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  if p_type not in ('go_deeper_opened', 'fact_saved') then
    raise exception 'daily.invalidNote' using errcode = '22023';
  end if;
  if not exists (select 1 from public.daily_answers a
                 where a.attempt_id = v.id and a.position = p_position and a.outcome is not null) then
    raise exception 'daily.notOpen' using errcode = 'P0001';
  end if;
  perform internal.track_daily(p_type, p_user_id,
    jsonb_build_object('date', v.date, 'position', p_position, 'catchUp', v.kind = 'catchup'));
end
$$;

revoke all on function
  public.daily_load_day(uuid, date),
  public.daily_load_attempt(uuid, uuid),
  public.daily_review(uuid, uuid),
  public.daily_note(uuid, uuid, text, int)
from public, anon, authenticated;
grant execute on function
  public.daily_load_day(uuid, date),
  public.daily_load_attempt(uuid, uuid),
  public.daily_review(uuid, uuid),
  public.daily_note(uuid, uuid, text, int)
to service_role;
