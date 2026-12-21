-- The opt-in mailing list (ADR-0019): only the server writes, nobody reads through the API, a
-- second sign-up doesn't leak, and a filled-in bot field stores nothing.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

delete from public.mailing_list;

-- Nobody but the server.
select ok(not has_table_privilege('anon', 'public.mailing_list', 'select'),
  'Browsers without a session cannot read the list');
select ok(not has_table_privilege('authenticated', 'public.mailing_list', 'select'),
  'Signed-in players cannot read the list');
select ok(not has_table_privilege('authenticated', 'public.mailing_list', 'insert'),
  'Signed-in players cannot write to the list');
select ok(not has_function_privilege('authenticated',
  'public.join_mailing_list(text, text, text, text, text)', 'execute'),
  'Signing up goes through the server only');
select ok((select relrowsecurity from pg_class where oid = 'public.mailing_list'::regclass),
  'Row-level security is on');

-- A sign-up is stored lowercased, with nothing that points to a player.
select public.join_mailing_list('  Sam@Example.COM ', 'GH', 'v1', 'results', '');
select is((select email from public.mailing_list), 'sam@example.com',
  'The address is stored trimmed and lowercased');
select is((select array[country, consent_version, source] from public.mailing_list),
  array['GH', 'v1', 'results'], 'Country, consent version and source are kept');
select is((select confirmed_at from public.mailing_list), null,
  'Nobody is confirmed until a confirmation email exists');

-- Signing up again updates the row and returns the same as the first time.
select lives_ok($$ select public.join_mailing_list('sam@example.com', '', 'v2', 'home', '') $$,
  'A second sign-up looks the same as the first');
select is((select array[country, consent_version, source] from public.mailing_list),
  array['GH', 'v2', 'results'],
  'It updates the consent, keeps the country it had and the first source');
select is((select count(*)::int from public.mailing_list), 1, 'One row per address');

-- A bot fills in the hidden field: nothing stored, nothing said.
select lives_ok($$ select public.join_mailing_list('bot@example.com', null, 'v1', 'home', 'http://spam') $$,
  'A filled-in hidden field is not told it was refused');
select is((select count(*)::int from public.mailing_list where email = 'bot@example.com'), 0,
  'and nothing is stored');

-- Input the server would never send is refused by the table.
select throws_ok($$ select public.join_mailing_list('not-an-email', null, 'v1', 'home', '') $$,
  '23514', null, 'An address without a domain is refused');

select * from finish();
rollback;
