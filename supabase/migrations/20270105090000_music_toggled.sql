-- Scenes, PR 3 (ADR-0044): each scene's music, with its own Music switch per phone or screen.
-- music_toggled records each switch: on or off, who switched (the host, a player or a big screen)
-- and whether a big screen is paired. No new personal data (ADR-0025).

-- ── Analytics ────────────────────────────────────────────────────────────────
alter table public.game_events drop constraint game_events_type_check;
alter table public.game_events add constraint game_events_type_check check (
  type ~ '^[a-z]+\.[a-z_]+$'
  or type in (
    'room_created', 'room_joined', 'game_started', 'question_answered', 'game_finished', 'rematch_voted',
    'daily_started', 'daily_finished', 'daily_shared',
    'challenge_created', 'challenge_opened', 'challenge_finished',
    'solo_started', 'solo_finished',
    'fact_saved', 'go_deeper_opened', 'reminder_opted_in',
    'account_created', 'pro_checkout_started', 'pro_subscribed',
    'account_linked', 'identity_moved', 'move_started', 'account_deleted',
    'crew_created', 'crew_joined', 'crown_claimed', 'crown_stolen', 'crown_defended',
    'crown_up_for_grabs_seen', 'crown_share_created', 'crown_share_opened', 'crown_share_answered',
    'screen_paired', 'screen_unpaired', 'buttons_only_set',
    'music_toggled'
  )
);

-- A phone in the room, or a big screen watching it, switched its music. Anyone else: not_member.
create function public.music_toggled(p_user_id uuid, p_room_id uuid, p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_role text;
begin
  if (internal.host(p_room_id, p_user_id)).id is not null then
    v_role := 'host';
  elsif exists (select 1 from public.room_players rp
                where rp.room_id = p_room_id and rp.user_id = p_user_id and rp.status = 'active') then
    v_role := 'player';
  elsif exists (select 1 from public.room_screens s
                where s.room_id = p_room_id and s.user_id = p_user_id and s.removed_at is null) then
    v_role := 'screen';
  else
    raise exception 'not_member' using errcode = '42501';
  end if;
  perform internal.track('music_toggled', p_room_id, p_user_id, jsonb_build_object(
    'on', p_on,
    'role', v_role,
    'screen', exists (select 1 from public.room_screens s
                      where s.room_id = p_room_id and s.removed_at is null)
  ), true);
end
$$;

revoke all on function public.music_toggled(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.music_toggled(uuid, uuid, boolean) to service_role;
