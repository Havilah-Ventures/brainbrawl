-- Phase B · sharing the Daily, and a fairer classic mix (ADR-0024, ADR-0026, ADR-0028).
-- Design: docs/tech/04-data-model.md#the-daily.

-- ── The classic mix leaves out faith ─────────────────────────────────────────
-- A Daily the whole world plays never quizzes one religion: faith questions are each about one
-- faith, whatever their region tag, so they stay an opt-in category in rooms. The first live mix
-- (22 December 2026) drew two, which the region caps couldn't catch.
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
    and not exists (select 1 from public.daily_questions dq where dq.question_id = q.id)
$$;

-- ── Sharing ──────────────────────────────────────────────────────────────────
-- Records `daily_shared` (ADR-0025) when a player shares their grid or a challenge, from their own
-- finished attempt. The challenge itself is signed by the server, never stored: nothing about
-- the sharer travels in the link.
create function public.daily_shared(p_user_id uuid, p_attempt_id uuid, p_method text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v public.daily_attempts;
begin
  v := internal.daily_own_attempt(p_user_id, p_attempt_id);
  if p_method not in ('grid', 'challenge') then
    raise exception 'daily.invalidNote' using errcode = '22023';
  end if;
  if v.status <> 'finished' then
    raise exception 'daily.notFinished' using errcode = 'P0001';
  end if;
  perform internal.track_daily('daily_shared', p_user_id, jsonb_build_object(
    'date', v.date, 'method', p_method, 'score', v.correct_count, 'catchUp', v.kind = 'catchup'));
end
$$;

revoke all on function public.daily_shared(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.daily_shared(uuid, uuid, text) to service_role;
