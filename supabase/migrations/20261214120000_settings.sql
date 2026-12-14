-- MVP step 6 (Settings): consents written by the user, feedback (FR-SET-6) and app releases for
-- "Update available" (FR-SET-7). 02_DB_DESIGN.md section 12.3.

-- Consents are append-only history: the user adds a row each time they change one (FR-SET-1)
grant insert on public.consents to authenticated;
create policy consents_insert on public.consents for insert to authenticated
  with check (user_id = (select auth.uid()));

create table public.feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  kind          text not null check (kind in ('bug', 'issue', 'idea')),
  message       text not null check (char_length(message) between 1 and 4000),
  reply_email   text check (reply_email is null or char_length(reply_email) <= 254),
  app_version   text check (char_length(app_version) <= 40),
  platform      text check (platform in ('android', 'ios', 'web')),
  os_version    text check (char_length(os_version) <= 40),
  device_model  text check (char_length(device_model) <= 80),
  language      text check (language in ('en', 'hi')),
  screenshot_key text,
  created_at    timestamptz not null default now()
);
create index feedback_user on public.feedback(user_id, created_at desc);
alter table public.feedback enable row level security;
grant select, insert on public.feedback to authenticated;
create policy feedback_insert on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()) and screenshot_key is null);
create policy feedback_read_own on public.feedback for select to authenticated
  using (user_id = (select auth.uid()));

create table public.app_releases (
  platform              text primary key check (platform in ('android', 'ios')),
  latest_version        text not null check (latest_version ~ '^\d+\.\d+\.\d+$'),
  min_supported_version text not null check (min_supported_version ~ '^\d+\.\d+\.\d+$'),
  notes_en              text not null default '' check (char_length(notes_en) <= 2000),
  notes_hi              text not null default '' check (char_length(notes_hi) <= 2000),
  store_url             text,
  released_at           timestamptz not null default now()
);
alter table public.app_releases enable row level security;
grant select on public.app_releases to anon, authenticated;
create policy app_releases_read on public.app_releases for select to anon, authenticated using (true);
