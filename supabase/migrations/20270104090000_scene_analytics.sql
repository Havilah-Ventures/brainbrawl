-- Scenes (ADR-0044): room_created and game_started say which scene the room was set in, so we can
-- see whether rooms with a chosen scene play and rematch more. A room without one is in the Crown
-- Room. No new personal data (ADR-0025). The bodies are 20261224120000_solo_rooms.sql's, plus scene.

create or replace function internal.on_room_created() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.solo then
    insert into public.player_firsts (user_id, room_id) values (new.created_by, new.id)
    on conflict (user_id) do nothing;
    return null;
  end if;
  perform internal.track('room_created', new.id, new.created_by, jsonb_build_object(
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty',
    'questionCount', new.settings -> 'questionCount', 'timeLimitMs', new.settings -> 'timeLimitMs',
    'familyFriendly', new.settings -> 'familyFriendly',
    'scene', coalesce(new.settings ->> 'scene', 'crownRoom')), true);
  return null;
end
$$;

create or replace function internal.on_game_started() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select r.solo from public.rooms r where r.id = new.room_id) then
    perform internal.track('solo_started', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
      'seq', new.seq, 'questionCount', new.question_count, 'timeLimitMs', new.settings -> 'timeLimitMs',
      'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty'), true,
      p_game_id => new.id);
    return null;
  end if;
  perform internal.track('game_started', new.room_id, internal.host_user(new.room_id), jsonb_build_object(
    'seq', new.seq, 'rematch', new.seq > 1, 'questionCount', new.question_count,
    'players', (select count(*) from public.game_players gp where gp.game_id = new.id),
    'categories', new.settings -> 'categories', 'difficulty', new.settings -> 'difficulty',
    'scene', coalesce(new.settings ->> 'scene', 'crownRoom')), false,
    p_game_id => new.id);
  return null;
end
$$;
