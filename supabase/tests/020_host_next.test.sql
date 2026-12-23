-- classic@v2's Next (ADR-0034): only the host; only after a screen has shown for nextMinMs; from
-- the reveal the standings follow in full, from the standings the next intro starts now; in solo
-- the intro starts now; never on the last question or in a game without Next. Closing a round
-- reads the game's own pace.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(19);

select pg_temp.new_user() as u_host \gset
select pg_temp.new_user() as u_sam \gset
select pg_temp.new_room('NXTR23', :'u_host') as room \gset
select pg_temp.add_player(:'room', :'u_sam', 'Sam', 'comet') as sam \gset
select pg_temp.start_game(:'room') as game \gset
-- The quick pace: reveal 3.5 s, standings 2 s, Next after 1 s.
update public.games set ruleset_version = 2,
  pacing = '{"introMs":1500,"revealMs":3500,"boardMs":2000,"podiumMs":6000,"awardMs":1500,"closeFallbackMs":1500,"nextMinMs":1000}'
where id = :'game';
select id as r1 from public.rounds where game_id = :'game' and round_no = 1 \gset
select id as r2 from public.rounds where game_id = :'game' and round_no = 2 \gset

-- Round 1 closed `ago` before now(); round 2 scheduled as the close would: intro after 5.5 s.
create function pg_temp.closed_ago(p_ago interval) returns void language sql as $$
  update public.rounds set status = 'closed', closed_at = now() - p_ago, correct_choice = 0,
    intro_at = now() - p_ago - interval '30 seconds', revealed_at = now() - p_ago - interval '28 seconds',
    ends_at = now() - p_ago - interval '8 seconds',
    summary = '{"counts":[0,0,0,0],"gotIt":0,"moment":null,"players":[]}'
  where id = (select id from public.rounds where game_id = (select current_game_id from public.rooms where code = 'NXTR23') and round_no = 1);
  update public.rounds set status = 'scheduled',
    intro_at = now() - p_ago + interval '5.5 seconds',
    revealed_at = now() - p_ago + interval '7 seconds',
    ends_at = now() - p_ago + interval '27 seconds'
  where id = (select id from public.rounds where game_id = (select current_game_id from public.rooms where code = 'NXTR23') and round_no = 2);
$$;

-- ── Who may ──────────────────────────────────────────────────────────────────
select pg_temp.closed_ago(interval '2 seconds');
select ok(not has_function_privilege('anon', 'public.advance_round(uuid, uuid)', 'execute')
          and not has_function_privilege('authenticated', 'public.advance_round(uuid, uuid)', 'execute'),
  'Only the server may call advance_round');
set local role service_role;
select throws_ok(format($$ select public.advance_round(%L, %L) $$, :'u_sam', :'room'), '42501', 'not_host',
  'A player who is not the host cannot press Next');
reset role;

-- ── From the reveal ──────────────────────────────────────────────────────────
select pg_temp.closed_ago(interval '0.5 seconds');
select state_version as v0 from public.rooms where id = :'room' \gset
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'too_early',
  'Next before the reveal has shown for 1 s does nothing');
reset role;
select is((select intro_at from public.rounds where id = :'r2'), now() + interval '5 seconds',
  'and the next intro keeps its time');

select pg_temp.closed_ago(interval '2 seconds');
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'advanced',
  'Next on the reveal after 1 s moves on');
reset role;
select is((select intro_at from public.rounds where id = :'r2'), now() + interval '2 seconds',
  'to the standings, which show for their full 2 s before the intro');
select is((select ends_at - revealed_at from public.rounds where id = :'r2'), interval '20 seconds',
  'The next question keeps its full time');
select is((select revealed_at - intro_at from public.rounds where id = :'r2'), interval '1.5 seconds',
  'and its intro its full length');
select ok((select state_version from public.rooms where id = :'room') > :v0, 'The room''s version moves on');
select is((select payload ->> 'roundNo' from public.game_events where room_id = :'room' and type = 'round.advanced'),
  '1', 'Next is logged as round.advanced, for the count per game');

-- ── From the standings ───────────────────────────────────────────────────────
-- Closed 4 s ago: the standings began 0.5 s ago.
select pg_temp.closed_ago(interval '4 seconds');
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'too_early',
  'Next before the standings have shown for 1 s does nothing');
reset role;
-- Closed 4.5 s ago: the standings began 1 s ago.
select pg_temp.closed_ago(interval '4.5 seconds');
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'advanced', 'After 1 s on the standings, Next moves on');
reset role;
select is((select intro_at from public.rounds where id = :'r2'), now(), 'and the next intro starts now');

-- ── Solo ─────────────────────────────────────────────────────────────────────
update public.rooms set solo = true where id = :'room';
select pg_temp.closed_ago(interval '1.5 seconds');
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'advanced', 'In solo, Next works from the reveal');
reset role;
select is((select intro_at from public.rounds where id = :'r2'), now(),
  'and goes straight to the next intro: the reveal covers the standings'' slot');
update public.rooms set solo = false where id = :'room';

-- ── Nothing to skip ──────────────────────────────────────────────────────────
-- Once the intro has begun, there is nothing left to skip.
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'none', 'Next once the next round has begun does nothing');
reset role;
update public.games set pacing = pacing - 'nextMinMs' where id = :'game';
select pg_temp.closed_ago(interval '2 seconds');
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'none',
  'A game at a pace without Next (classic@v1) never skips');
reset role;

-- ── Closing reads the game's pace ────────────────────────────────────────────
update public.rounds set status = 'scheduled', closed_at = null, correct_choice = null, summary = null where id = :'r2';
set local role service_role;
select is(public.load_round_for_close(:'u_sam', :'r2') -> 'pacing' ->> 'boardMs', '2000',
  'Closing a round gets the game''s own pace, so the next round follows it');
reset role;

-- The last question: no next round.
update public.rounds set status = 'closed', closed_at = now() - interval '2 seconds', correct_choice = 0,
  intro_at = coalesce(intro_at, now() - interval '30 seconds'), revealed_at = coalesce(revealed_at, now() - interval '28 seconds'),
  ends_at = coalesce(ends_at, now() - interval '8 seconds'),
  summary = '{"counts":[0,0,0,0],"gotIt":0,"moment":null,"players":[]}'
where game_id = :'game';
update public.games set pacing = pacing || '{"nextMinMs":1000}' where id = :'game';
set local role service_role;
select is(public.advance_round(:'u_host', :'room') ->> 'status', 'none', 'There is no Next after the last question');
reset role;

select * from finish();
rollback;
