-- Phase 0 · milestone 0.5: default-deny privileges and the question bank tables.
-- Design: docs/tech/04-data-model.md#content and docs/tech/06-security-model.md#database-access.

-- ─── Default deny ─────────────────────────────────────────────────────────────
-- Supabase grants anon and authenticated access to new objects in public by default.
-- Revoke that for everything created from here on, so a forgotten revoke can't expose a table.
-- Players reach data only through security-definer functions granted one at a time.
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- Postgres lets PUBLIC execute every new function. That default is global, so it can only be
-- revoked globally (no "in schema"). Each function is then granted to exactly one role.
alter default privileges revoke execute on functions from public;

-- The server (secret key) works on every table, also those that later migrations create.
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;

-- Nothing uses GraphQL, and it would be a second door into the schema.
drop extension if exists pg_graphql;

-- ─── Content ──────────────────────────────────────────────────────────────────

-- Launch categories. Display names are UI copy (category.{id}), not data.
create table public.categories (
  id    text primary key check (id ~ '^[a-z][a-z-]{1,23}$'),
  sort  smallint not null unique
);

-- The full ADR-0007 record, so Phase 2's AI pipeline needs no migration.
-- Clients can never read this table: questions reach players only through the round functions.
create table public.questions (
  id                   uuid primary key default gen_random_uuid(),
  ref                  text not null unique check (ref ~ '^[a-z]+-[0-9]{4}$'),
  category_id          text not null references public.categories,
  text                 text not null check (char_length(text) between 10 and 140),
  options              text[] not null check (cardinality(options) = 4 and array_position(options, null) is null),
  correct_index        smallint not null check (correct_index between 0 and 3),
  explanation          text not null check (char_length(explanation) <= 200),
  source_url           text not null check (source_url ~ '^https://'),
  source_quote         text not null,
  difficulty_declared  text not null check (difficulty_declared in ('easy', 'medium', 'hard')),
  difficulty_observed  real check (difficulty_observed between 0 and 1),
  age_rating           text not null check (age_rating in ('all', 'adult')),
  locale               text not null default 'en',
  tags                 text[] not null default '{}',
  generation_model     text,
  prompt_version       text,
  verifier_model       text,
  verification_status  text not null default 'manual'
                       check (verification_status in ('manual', 'verified', 'flagged', 'failed')),
  confidence           real check (confidence between 0 and 1),
  reviewer_id          uuid,
  reviewer_notes       text,
  status               text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  created_at           timestamptz not null default now(),
  approved_at          timestamptz,
  check (status <> 'approved' or approved_at is not null)
);

comment on column public.questions.correct_index is
  'Index into options as authored. Never sent to a client; rounds shuffle the display order.';
comment on column public.questions.difficulty_observed is
  'Share of players who answered correctly, learned from play.';

create index questions_pick on public.questions (category_id, difficulty_declared)
  where status = 'approved';

-- RLS on with no policies, and no privileges for players: only the server and
-- security-definer functions read these tables.
alter table public.categories enable row level security;
alter table public.questions  enable row level security;
revoke all on public.categories, public.questions from anon, authenticated;
grant all on public.categories, public.questions to service_role;
