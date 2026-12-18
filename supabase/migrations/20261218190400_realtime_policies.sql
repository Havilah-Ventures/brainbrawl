-- Phase 1 · milestone 1.2a: private room channels (docs/tech/06#realtime).
-- Topic: room:{roomId}. Realtime checks these policies when a phone joins a private channel.

-- Receive broadcasts and presence: members of the room only.
create policy "members read room channel" on realtime.messages
for select to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and public.is_room_member(split_part(realtime.topic(), ':', 2))
  and split_part(realtime.topic(), ':', 1) = 'room'
);

-- Send: presence only. Phones never send broadcasts; only the database does (realtime.send).
create policy "members track presence" on realtime.messages
for insert to authenticated
with check (
  realtime.messages.extension = 'presence'
  and public.is_room_member(split_part(realtime.topic(), ':', 2))
  and split_part(realtime.topic(), ':', 1) = 'room'
);
