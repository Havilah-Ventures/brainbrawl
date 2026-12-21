-- The opt-in mailing list (ADR-0019), step 1: collect, send nothing. Adults sign up on /news,
-- apart from play: no user id, nickname, room or game is stored with an address. Only the server
-- writes, through join_mailing_list; nobody reads it through the API. The 30-day clean-up of play
-- data leaves it alone, because people asked to be kept.

create table public.mailing_list (
  email             text primary key
                    check (char_length(email) <= 254
                       and email = lower(email)
                       and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  country           text check (country ~ '^[A-Z]{2}$'),
  consent_version   text not null check (consent_version ~ '^v[0-9]+$'),
  source            text not null check (source in ('home', 'privacy', 'results')),
  signed_up_at      timestamptz not null default now(),
  consented_at      timestamptz not null default now(),
  confirmed_at      timestamptz,
  unsubscribe_token uuid not null unique default gen_random_uuid()
);

alter table public.mailing_list enable row level security;
revoke all on public.mailing_list from anon, authenticated;
grant all on public.mailing_list to service_role;

-- Signing up again updates the consent and the country, keeps the first source and date, and
-- returns the same nothing either way: the caller can't learn whether an address was there.
-- A filled-in hidden field (p_website) means a bot: nothing is stored, and it isn't told.
create function public.join_mailing_list(
  p_email text, p_country text, p_consent_version text, p_source text, p_website text
) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if coalesce(p_website, '') <> '' then
    return;
  end if;
  insert into public.mailing_list (email, country, consent_version, source)
  values (lower(btrim(p_email)), nullif(p_country, ''), p_consent_version, p_source)
  on conflict (email) do update set
    country = coalesce(excluded.country, public.mailing_list.country),
    consent_version = excluded.consent_version,
    consented_at = now();
end
$$;

revoke execute on function public.join_mailing_list(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.join_mailing_list(text, text, text, text, text) to service_role;

-- Sign-ups per day and where they came from: does the results-screen link recruit? No addresses.
create view metrics.mailing_list_signups with (security_invoker = true) as
select signed_up_at::date as day, source, count(*) as sign_ups
from public.mailing_list
group by 1, 2;
