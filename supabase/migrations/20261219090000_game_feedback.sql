-- Playtest 1: the rating after every game (docs/playtest/playtest-1.md). How fun it was (1–5),
-- whether they'd play again with this group, and an optional moment. Only the BrainBrawl team
-- reads it; it goes with the game when the room is deleted after 30 days (ADR-0009).

create table public.game_feedback (
  game_id     uuid not null references public.games on delete cascade,
  player_id   uuid not null references public.room_players on delete cascade,
  fun         smallint not null check (fun between 1 and 5),
  play_again  boolean not null,
  moment      text check (char_length(moment) between 1 and 280),
  sent_at     timestamptz not null default now(),
  primary key (game_id, player_id)
);
create index game_feedback_player on public.game_feedback (player_id);

alter table public.game_feedback enable row level security;
revoke all on public.game_feedback from anon, authenticated;
grant all on public.game_feedback to service_role;

-- Anyone who played a finished game may rate it, also after a rematch has started; sending
-- again replaces their rating.
create function public.submit_feedback(
  p_user_id uuid, p_game_id uuid, p_fun int, p_play_again boolean, p_moment text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me uuid;
begin
  select gp.player_id into v_me from public.game_players gp
  join public.room_players rp on rp.id = gp.player_id
  where gp.game_id = p_game_id and rp.user_id = p_user_id;
  if v_me is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if (select status from public.games where id = p_game_id) is distinct from 'finished' then
    raise exception 'not_in_results' using errcode = 'P0001';
  end if;

  insert into public.game_feedback (game_id, player_id, fun, play_again, moment)
  values (p_game_id, v_me, p_fun, p_play_again, nullif(btrim(p_moment), ''))
  on conflict (game_id, player_id) do update set
    fun = excluded.fun, play_again = excluded.play_again, moment = excluded.moment,
    sent_at = now();
end
$$;

grant execute on function public.submit_feedback(uuid, uuid, int, boolean, text) to service_role;
