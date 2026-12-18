-- Grants and RLS (docs/tech/07#database-tests-pgtap): players can't touch any table directly,
-- and tables created later get no player privileges by default.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- Every table in public has RLS on.
select is_empty(
  $$ select tablename from pg_tables where schemaname = 'public' and not rowsecurity $$,
  'RLS is enabled on every table in public'
);

-- anon and authenticated hold no privilege on any table in public.
select is_empty(
  $$ select grantee || ' ' || privilege_type || ' ' || table_name
     from information_schema.role_table_grants
     where table_schema = 'public' and grantee in ('anon', 'authenticated') $$,
  'anon and authenticated have no table privileges in public'
);

-- A table created later, the way a future migration would, starts with no player access.
create table public.pgtap_probe (id int);
select ok(
  not has_table_privilege('anon', 'public.pgtap_probe', 'select')
  and not has_table_privilege('authenticated', 'public.pgtap_probe', 'select')
  and not has_table_privilege('authenticated', 'public.pgtap_probe', 'insert'),
  'A new table in public gets no player privileges by default'
);
create function public.pgtap_probe_fn() returns int language sql as 'select 1';
select ok(
  not has_function_privilege('anon', 'public.pgtap_probe_fn()', 'execute')
  and not has_function_privilege('authenticated', 'public.pgtap_probe_fn()', 'execute'),
  'A new function in public is not executable by players by default'
);
select ok(
  has_table_privilege('service_role', 'public.pgtap_probe', 'select, insert, update, delete'),
  'A new table in public is fully available to the server role'
);

select hasnt_extension('pg_graphql', 'The GraphQL endpoint is disabled');

-- As a player: reading or writing the content tables is refused outright.
set local role anon;
select throws_ok('select * from public.questions', '42501', null, 'anon cannot read questions');
select throws_ok('select * from public.categories', '42501', null, 'anon cannot read categories');
reset role;

set local role authenticated;
select throws_ok('select correct_index from public.questions', '42501', null,
  'authenticated cannot read questions (the answer key)');
select throws_ok($$ insert into public.categories values ('hacked', 99) $$, '42501', null,
  'authenticated cannot insert categories');
select throws_ok($$ update public.questions set correct_index = 0 $$, '42501', null,
  'authenticated cannot update questions');
reset role;

-- The server role (secret key) keeps full access.
set local role service_role;
select isnt_empty('select id from public.questions', 'service_role can read questions');
select isnt_empty('select id from public.categories', 'service_role can read categories');
reset role;

select * from finish();
rollback;
