-- Phase B · a Daily's theme for a challenge link's preview image (ADR-0024: "the day's theme and
-- 'Can you beat 6/7?'"). The theme only: never a question. Null for a classic mix or no Daily.
create function public.daily_theme(p_date date) returns text
language sql stable security definer set search_path = ''
as $$
  select p.theme from public.daily_puzzles p where p.date = p_date
$$;

revoke all on function public.daily_theme(date) from public, anon, authenticated;
grant execute on function public.daily_theme(date) to service_role;
