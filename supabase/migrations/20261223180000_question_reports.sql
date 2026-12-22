-- Phase B · question health and reports (ADR-0025, ADR-0030): "Was any question wrong or unclear?"
-- after a game or a Daily, a review queue, and offensive reports pulled from play at once.
-- Design: docs/tech/04-data-model.md#question-reports.

-- ── Tables ───────────────────────────────────────────────────────────────────
-- One report per player per question, so nobody counts twice. Tied to the anonymous id: deleted
-- with it, and after 30 days in any case (ADR-0025); never shown, never read by players.
create table public.question_reports (
  question_id  uuid not null references public.questions on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  reason       text not null check (reason in ('wrong', 'unclear', 'outdated', 'offensive')),
  mode         text not null check (mode in ('room', 'daily', 'challenge')),
  reported_at  timestamptz not null default now(),
  primary key (question_id, user_id)
);
create index question_reports_user on public.question_reports (user_id);
create index question_reports_time on public.question_reports (reported_at);

-- Anonymous totals per question and reason, with no ids: kept for good, like the answer stats.
create table public.question_report_totals (
  question_id  uuid not null references public.questions on delete cascade,
  reason       text not null check (reason in ('wrong', 'unclear', 'outdated', 'offensive')),
  reports      integer not null default 0 check (reports >= 0),
  primary key (question_id, reason)
);

-- The review queue: a question is flagged by 3 reports since its last review, or held (out of
-- play) by an offensive report. The team resolves it with internal.resolve_question_review once
-- the question is fixed in the seed, retired, or found fine.
create table public.question_reviews (
  question_id  uuid primary key references public.questions on delete cascade,
  flagged_at   timestamptz not null default now(),
  held         boolean not null default false,
  resolved_at  timestamptz,
  note         text check (char_length(note) <= 500)
);

alter table public.question_reports       enable row level security;
alter table public.question_report_totals enable row level security;
alter table public.question_reviews       enable row level security;
revoke all on public.question_reports, public.question_report_totals, public.question_reviews
  from anon, authenticated, service_role;

-- Held questions are out of rooms and new classic mixes until they're reviewed.
create function internal.question_held(p_question_id uuid) returns boolean
language sql stable set search_path = ''
as $$
  select exists (select 1 from public.question_reviews r where r.question_id = p_question_id and r.held)
$$;

-- ── Reporting ────────────────────────────────────────────────────────────────
-- A player reports a question they were shown, once its answer is out: a closed round of a game
-- they were in from that round, or a scored answer in their own Daily. Nothing before the reveal,
-- so a report can never probe the answer key. A second report of the same question is ignored.
create function public.report_question(
  p_user_id uuid, p_reason text,
  p_round_id uuid default null, p_attempt_id uuid default null, p_position int default null
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_question uuid;
  v_mode text;
  v_review public.question_reviews;
  v_recent int;
begin
  if p_reason is null or p_reason not in ('wrong', 'unclear', 'outdated', 'offensive') then
    raise exception 'report.invalid' using errcode = '22023';
  end if;

  if p_round_id is not null and p_attempt_id is null then
    select r.question_id into v_question
    from public.rounds r
    join public.game_players gp on gp.game_id = r.game_id and gp.first_round_no <= r.round_no
    join public.room_players rp on rp.id = gp.player_id
    where r.id = p_round_id and r.status = 'closed' and rp.user_id = p_user_id;
    v_mode := 'room';
  elsif p_attempt_id is not null and p_round_id is null then
    select dq.question_id into v_question
    from public.daily_attempts v
    join public.daily_answers a on a.attempt_id = v.id and a.position = p_position
    join public.daily_questions dq on dq.date = v.date and dq.position = p_position
    where v.id = p_attempt_id and v.user_id = p_user_id and a.outcome is not null;
    v_mode := 'daily';
  else
    raise exception 'report.invalid' using errcode = '22023';
  end if;
  if v_question is null then
    raise exception 'report.notRevealed' using errcode = 'P0001';
  end if;

  insert into public.question_reports (question_id, user_id, reason, mode)
  values (v_question, p_user_id, p_reason, v_mode)
  on conflict (question_id, user_id) do nothing;
  if not found then return; end if;

  insert into public.question_report_totals as t (question_id, reason, reports)
  values (v_question, p_reason, 1)
  on conflict (question_id, reason) do update set reports = t.reports + 1;

  select * into v_review from public.question_reviews where question_id = v_question;
  select count(*) into v_recent from public.question_reports
  where question_id = v_question
    and (v_review.resolved_at is null or reported_at > v_review.resolved_at);

  -- Flag it (or reopen it), and hold it on an offensive report; an open flag keeps its first time.
  if p_reason = 'offensive' or v_recent >= 3 then
    if v_review.question_id is null then
      insert into public.question_reviews (question_id, held) values (v_question, p_reason = 'offensive');
    elsif v_review.resolved_at is not null then
      update public.question_reviews
      set flagged_at = now(), resolved_at = null, held = p_reason = 'offensive'
      where question_id = v_question;
    elsif p_reason = 'offensive' then
      update public.question_reviews set held = true where question_id = v_question;
    end if;
  end if;
end
$$;

grant execute on function public.report_question(uuid, text, uuid, uuid, int) to service_role;

-- The team's verdict, run from the SQL editor: the question is back in play and off the queue.
-- New reports after this reopen it.
create function internal.resolve_question_review(p_ref text, p_note text) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  v_question uuid;
begin
  select id into v_question from public.questions where ref = p_ref;
  if v_question is null then
    raise exception 'no question %', p_ref;
  end if;
  insert into public.question_reviews as r (question_id, held, resolved_at, note)
  values (v_question, false, now(), p_note)
  on conflict (question_id) do update set held = false, resolved_at = now(), note = excluded.note;
end
$$;

-- ── Retention ────────────────────────────────────────────────────────────────
-- Reports older than 30 days go (ADR-0025); their totals stay, with no ids.
create function internal.clear_question_reports() returns void
language sql volatile set search_path = ''
as $$ delete from public.question_reports where reported_at < now() - interval '30 days' $$;

select cron.schedule('clear-question-reports', '20 3 * * *', 'select internal.clear_question_reports()');

-- ── Held questions leave play ────────────────────────────────────────────────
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
        and q.category_id in (select jsonb_array_elements_text(v_room.settings -> 'categories'))
        and not exists (select 1 from public.daily_questions dq
                        where dq.question_id = q.id and not internal.daily_over(dq.date))
        and not internal.question_held(q.id)
    ), '[]'::jsonb)
  );
end
$$;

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
    and not internal.question_held(q.id)
$$;

-- ── The review queue ─────────────────────────────────────────────────────────
-- Everything the team should look at (ADR-0025): open reviews, and questions whose first answers
-- look wrong after 200 of them: under 5% or over 97% correct, or an option picked by under 2%
-- (a giveaway distractor). A question reviewed since leaves the list until it's reported again.
create view metrics.question_review with (security_invoker = true) as
  with stats as (
    select s.question_id, sum(s.shown)::int as shown, sum(s.answered)::int as answered,
      sum(s.correct)::int as correct,
      array[sum(s.picks[1]), sum(s.picks[2]), sum(s.picks[3]), sum(s.picks[4])]::int[] as picks
    from public.question_stats s group by s.question_id
  ),
  reports as (
    select question_id, jsonb_object_agg(reason, reports) as by_reason, sum(reports)::int as total
    from public.question_report_totals group by question_id
  ),
  checks as (
    select q.id, q.ref, q.category_id, q.text, q.status,
      r.flagged_at, coalesce(r.held, false) as held, r.resolved_at,
      st.shown, round(st.correct::numeric / nullif(st.shown, 0), 3) as correct_rate,
      st.shown >= 200 and st.correct::numeric / st.shown < 0.05 as too_hard,
      st.shown >= 200 and st.correct::numeric / st.shown > 0.97 as too_easy,
      st.shown >= 200 and st.answered > 0 and exists (
        select 1 from unnest(st.picks) with ordinality p(n, i)
        where i - 1 <> q.correct_index and n::numeric / st.answered < 0.02) as giveaway,
      rp.by_reason as reports, coalesce(rp.total, 0) as reports_total,
      (select min(dq.date) from public.daily_questions dq
       where dq.question_id = q.id and not internal.daily_over(dq.date)) as in_daily
    from public.questions q
    left join public.question_reviews r on r.question_id = q.id
    left join stats st on st.question_id = q.id
    left join reports rp on rp.question_id = q.id
  )
  select ref, category_id, text, status, held, flagged_at, in_daily, reports, reports_total,
    shown, correct_rate, too_hard, too_easy, giveaway
  from checks
  where (flagged_at is not null and resolved_at is null)
     or (resolved_at is null and (too_hard or too_easy or giveaway))
  order by held desc, flagged_at nulls last, reports_total desc;

-- ── The game's questions after it ends ───────────────────────────────────────
-- ADR-0030: reports are made after the game, from a list of its questions. The finished game's
-- snapshot lists them. Otherwise the same as 20261218220000_snapshot_game_categories.sql.
create or replace function public.get_room_snapshot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_now    timestamptz := now();
  v_room   public.rooms;
  v_me     public.room_players;
  v_game   public.games;
  v_round  public.rounds;
  v_closed public.rounds;
  v_mine   public.game_players;
  v_game_json jsonb;
begin
  select * into v_room from public.rooms where code = upper(p_code) and status <> 'closed';
  if found then
    v_me := internal.member(v_room.id);
  end if;
  if v_me.id is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if v_room.current_game_id is not null then
    select * into v_game from public.games where id = v_room.current_game_id;
    select * into v_mine from public.game_players where game_id = v_game.id and player_id = v_me.id;
    select * into v_round from public.rounds
    where game_id = v_game.id and status <> 'pending' order by round_no desc limit 1;
    select * into v_closed from public.rounds
    where game_id = v_game.id and status = 'closed' order by round_no desc limit 1;

    v_game_json := jsonb_build_object(
      'id', v_game.id,
      'seq', v_game.seq,
      'questionCount', v_game.question_count,
      'categories', v_game.settings -> 'categories',
      'pacing', v_game.pacing,
      'status', v_game.status,
      'round', case when v_round.id is null then null else jsonb_build_object(
        'id', v_round.id,
        'no', v_round.round_no,
        'introAt', internal.ms(v_round.intro_at),
        'revealedAt', internal.ms(v_round.revealed_at),
        'endsAt', internal.ms(v_round.ends_at),
        'closedAt', internal.ms(v_round.closed_at),
        'timeLimitMs', v_round.time_limit_ms,
        'question', case when v_now >= v_round.revealed_at then internal.question_json(v_round) end,
        'answered', (select count(*) from public.answers a where a.round_id = v_round.id),
        'eligible', (select count(*) from internal.eligible_players(v_round)),
        'myChoice', (select a.choice from public.answers a
                     where a.round_id = v_round.id and a.player_id = v_me.id)
      ) end,
      'result', case when v_closed.id is not null then internal.round_result_json(v_closed) end,
      'standings', internal.standings_json(v_game.id),
      'final', case when v_game.status = 'finished' then jsonb_build_object(
        'awards', v_game.awards,
        -- The rounds this player was shown, for "Was any question wrong or unclear?" (ADR-0030).
        -- Every answer is out by now; a late joiner gets only the rounds they played.
        'questions', coalesce((
          select jsonb_agg(jsonb_build_object('roundId', r.id, 'no', r.round_no, 'text', q.text)
                           order by r.round_no)
          from public.rounds r join public.questions q on q.id = r.question_id
          where r.game_id = v_game.id and r.status = 'closed'
            and v_mine.player_id is not null and r.round_no >= v_mine.first_round_no), '[]'::jsonb)
      ) end,
      'rematchVotes', coalesce((
        select jsonb_agg(rv.player_id order by rv.voted_at)
        from public.rematch_votes rv where rv.game_id = v_game.id), '[]'::jsonb)
    );
  end if;

  return jsonb_build_object(
    'v', 1,
    'stateVersion', v_room.state_version,
    'serverNow', internal.ms(v_now),
    'room', jsonb_build_object(
      'id', v_room.id, 'code', v_room.code, 'status', v_room.status,
      'hostPlayerId', v_room.host_player_id, 'settings', v_room.settings
    ),
    'me', jsonb_build_object(
      'playerId', v_me.id,
      'isHost', v_me.id = v_room.host_player_id,
      'inGame', v_mine.player_id is not null,
      'firstRoundNo', v_mine.first_round_no
    ),
    'players', (
      select jsonb_agg(jsonb_build_object(
               'id', rp.id, 'nickname', rp.nickname, 'avatar', rp.avatar,
               'status', rp.status, 'connected', internal.connected(rp))
             order by rp.joined_at)
      from public.room_players rp where rp.room_id = v_room.id
    ),
    'game', v_game_json
  );
end
$$;
