-- Phase 1 · milestone 1.5a: each standings entry also carries right answers and the best
-- streak, for the final results card (design guide §13.13: points · correct · best streak).
-- Same signature, so every function that calls it picks the new fields up.

create or replace function internal.standings_json(p_game_id uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'playerId', gp.player_id, 'rank', gp.rank, 'prevRank', gp.prev_rank,
           'score', gp.score, 'streak', gp.streak,
           'rightAnswers', gp.correct_count, 'bestStreak', gp.best_streak)
         order by gp.rank, rp.joined_at), '[]'::jsonb)
  from public.game_players gp join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = p_game_id
$$;
-- Named rightAnswers, not correct…: the answer-key tests reject any "correct…" key in a snapshot.
