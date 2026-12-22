-- News from the team, shown as a card on Home: an outage, planned work, a change to the privacy policy
-- or the terms (both promise to tell people in the app first). The team writes the rows in Supabase.
create table public.notices (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('problem', 'policy', 'news')),
  title_en   text not null check (char_length(title_en) between 1 and 120),
  title_hi   text not null check (char_length(title_hi) between 1 and 120),
  body_en    text not null default '' check (char_length(body_en) <= 1000),
  body_hi    text not null default '' check (char_length(body_hi) <= 1000),
  -- The page of the website that says more
  page       text check (page in ('privacy', 'terms')),
  starts_at  timestamptz not null default now(),
  -- Never for ever: a problem that is over must not stay on people's Home
  ends_at    timestamptz not null default now() + interval '30 days',
  check (ends_at > starts_at)
);
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;
grant select on public.notices to anon, authenticated;
-- One that hasn't started is nobody's business yet
create policy notices_read on public.notices for select to anon, authenticated
  using (now() between starts_at and ends_at);
