-- ADR-0042: every crew plays for the crown. New crews start with it on, and every crew that has it
-- off today is turned on. The column stays, so the team can still take the crown off one crew.
alter table public.crews alter column crowns_on set default true;
update public.crews set crowns_on = true where not crowns_on;
