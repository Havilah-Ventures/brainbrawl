-- ADR-0042: every crew plays for the crown, from its first game, with nobody turning it on.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select col_default_is('public', 'crews', 'crowns_on', 'true',
  'a new crew plays for the crown');
select is((select count(*)::int from public.crews where not crowns_on), 0,
  'no crew is left without the crown');

select * from finish();
rollback;
