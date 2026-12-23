-- Sign-in and moving phones (ADR-0036): accounts belong to linked users only and are read by their
-- owner; move codes hand a session over once, can be taken back, are limited, and are cleaned up.
begin;
create extension if not exists pgtap with schema extensions;
\ir fixtures/game.psql
select plan(46);

select pg_temp.new_user() as guest \gset
select pg_temp.new_user() as linked \gset
select pg_temp.new_user() as other \gset
select pg_temp.new_user() as newphone \gset
-- Google linked: the user is no longer anonymous.
update auth.users set is_anonymous = false where id in (:'linked', :'other');

-- ── Who can reach what ───────────────────────────────────────────────────────
select ok((select relrowsecurity from pg_class where oid = 'public.accounts'::regclass), 'accounts has RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.identity_moves'::regclass), 'identity_moves has RLS');
select ok(not has_table_privilege('authenticated', 'public.identity_moves', 'select'), 'phones never read moves');
select ok(not has_table_privilege('service_role', 'public.identity_moves', 'select'), 'nor does the server, but through its functions');
select ok(not has_function_privilege('anon', 'public.move_redeem(uuid, bytea)', 'execute'), 'anon cannot redeem a code');
select ok(not has_function_privilege('authenticated', 'public.account_delete(uuid)', 'execute'), 'a phone cannot delete an account itself');
select ok(has_function_privilege('service_role', 'public.move_start(uuid, bytea, bytea, text)', 'execute'), 'the server can start a move');

set local role service_role;

-- ── Accounts ─────────────────────────────────────────────────────────────────
select throws_ok(format($$ select public.account_create(%L, 'Ada', 'GB', 1990::smallint, 'crew') $$, :'guest'),
  'P0001', 'account.error.notLinked', 'A guest who has not linked Google has no account');
select throws_ok(format($$ select public.account_create(%L, 'Ada', 'GB', 1990::smallint, 'fun') $$, :'linked'),
  '22023', 'account.error.invalid', 'The purpose is one of four');
select lives_ok(format($$ select public.account_create(%L, 'Ada', 'GB', 1990::smallint, 'crew') $$, :'linked'),
  'A linked user gets an account');
select throws_ok(format($$ select public.account_create(%L, 'Ada', 'GB', 1990::smallint, 'crew') $$, :'linked'),
  'P0001', 'account.error.exists', 'Only once');
select throws_ok(format($$ select public.account_create(%L, 'A', 'GB', 1990::smallint, 'crew') $$, :'other'),
  '23514', null, 'A display name has 2 to 16 characters');
select throws_ok(format($$ select public.account_create(%L, 'Bo', 'gb', 1990::smallint, 'crew') $$, :'other'),
  '23514', null, 'A country is two capital letters');
select is((select count(*) from public.game_events where type = 'account_linked' and user_id = :'linked'
           and mode = 'account' and payload = '{"purpose":"crew"}'), 1::bigint, 'account_linked is recorded with its purpose');
update public.accounts set last_seen_at = now() - interval '1 day' where user_id = :'linked';
select is(public.account_load(:'linked') ->> 'displayName', 'Ada', 'The owner loads their account');
select ok((select last_seen_at > now() - interval '1 minute' from public.accounts where user_id = :'linked'),
  'and loading it counts as being seen');
select is(public.account_load(:'guest'), null, 'A guest has none');
select lives_ok(format($$ select public.account_rename(%L, 'Ada K.') $$, :'linked'), 'The owner renames it');
select is((select display_name from public.accounts where user_id = :'linked'), 'Ada K.', 'to the new name');
select throws_ok(format($$ select public.account_rename(%L, 'Zed') $$, :'guest'),
  'P0001', 'account.error.none', 'Nothing to rename without an account');

reset role;
select ok(not has_table_privilege('authenticated', 'public.accounts', 'select'),
  'Phones never read accounts directly: the owner reads theirs through the server');
set local role service_role;

-- ── Moving: start, use once ──────────────────────────────────────────────────
select public.move_start(:'guest', sha256('CODE-A'), sha256('BACK-A'), 'encrypted-token-a-0123456789') as expires \gset
select ok(:'expires'::timestamptz between now() + interval '14 minutes' and now() + interval '16 minutes',
  'A move code runs for 15 minutes');
select is(public.move_status(sha256('BACK-A')), 'waiting', 'The old phone sees it waiting');
select is(public.move_redeem(:'newphone', sha256('WRONG')), null, 'A wrong code does nothing');
select is(public.move_redeem(:'guest', sha256('CODE-A')), null, 'A phone cannot move to itself');
create temp table got as select public.move_redeem(:'newphone', sha256('CODE-A')) as j;
select is((select j ->> 'userId' from got), :'guest', 'The right code hands over the old player');
select is((select j ->> 'token' from got), 'encrypted-token-a-0123456789', 'with their encrypted session');
select is(public.move_redeem(:'newphone', sha256('CODE-A')), null, 'Only once');
select is(public.move_status(sha256('BACK-A')), 'used', 'and the old phone learns it was used');
select throws_ok($$ select public.move_take_back(sha256('BACK-A')) $$, 'P0001', 'move.error.gone',
  'A used move cannot be taken back');
select results_eq(format($$ select type from public.game_events where user_id = %L and mode = 'account' order by id $$, :'guest'),
  $$ values ('move_started'), ('identity_moved') $$, 'move_started and identity_moved are recorded');

-- ── Taking it back, and codes that run out ───────────────────────────────────
select public.move_start(:'other', sha256('CODE-B'), sha256('BACK-B'), 'encrypted-token-b-0123456789');
reset role;
update public.identity_moves set expires_at = now() - interval '1 minute' where code_hash = sha256('CODE-B');
set local role service_role;
select is(public.move_status(sha256('BACK-B')), 'expired', 'A code that ran out still waits to be taken back');
select is(public.move_redeem(:'newphone', sha256('CODE-B')), null, 'but can no longer be used');
select is(public.move_take_back(sha256('BACK-B')) ->> 'token', 'encrypted-token-b-0123456789',
  'The old phone takes its session back: nothing is lost');
select is(public.move_status(sha256('BACK-B')), 'gone', 'and the move is over');

-- ── Limits ───────────────────────────────────────────────────────────────────
select public.move_start(:'other', sha256('C1'), sha256('B1'), 'encrypted-token-c-0123456789');
select public.move_start(:'other', sha256('C2'), sha256('B2'), 'encrypted-token-c-0123456789');
reset role;
select is((select count(*) from public.identity_moves where user_id = :'other' and used_at is null and taken_back_at is null),
  1::bigint, 'A new code replaces the one before it');
set local role service_role;
select throws_ok(format($$ select public.move_start(%L, sha256('C3'), sha256('B3'), 'encrypted-token-c-0123456789') $$, :'other'),
  'P0001', 'move.error.tooMany', 'At most 3 codes an hour');
select is((select count(*) from generate_series(1, 10) g where public.move_redeem(:'linked', sha256(('NOPE' || g)::bytea)) is null),
  10::bigint, 'Wrong tries count');
select throws_ok(format($$ select public.move_redeem(%L, sha256('NOPE')) $$, :'linked'),
  'P0001', 'move.error.tooMany', 'and the eleventh try in an hour is refused');

-- ── Replacing the new phone's guest, deleting an account ─────────────────────
select is(public.discard_guest(:'newphone'), true, 'The new phone''s own guest is replaced');
select is(public.discard_guest(:'linked'), false, 'but never a user who signed in');
select lives_ok(format($$ select public.account_delete(%L) $$, :'linked'), 'An owner deletes their account');
reset role;
select ok(not exists (select 1 from auth.users where id = :'linked'), 'and their user goes with it');
set local role service_role;
-- Only this test's own event: now() is the same for its whole transaction.
select is((select count(*) from public.game_events
           where type = 'account_deleted' and user_id is null and created_at = now()), 1::bigint,
  'account_deleted is recorded with no user id');

-- ── Clean-up ─────────────────────────────────────────────────────────────────
reset role;
update public.identity_moves set used_at = now() - interval '25 hours' where code_hash = sha256('CODE-A');
update auth.users set created_at = now() - interval '25 months', last_sign_in_at = now() - interval '25 months'
where id = :'other';
select internal.delete_old_data();
select ok(not exists (select 1 from public.identity_moves where code_hash = sha256('CODE-A')),
  'A used move is deleted after 24 hours');
select ok(not exists (select 1 from auth.users where id = :'other'), 'An account unused for 24 months is deleted');

select * from finish();
rollback;
