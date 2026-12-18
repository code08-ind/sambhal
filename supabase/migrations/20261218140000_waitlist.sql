-- The website's waitlist (FR-WEB-1): one email when Sambhal is ready. 02_DB_DESIGN.md section 12.7.
create table public.waitlist (
  email      text primary key check (email = lower(email) and char_length(email) <= 254
                                     and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  language   text not null default 'en' check (language in ('en', 'hi')),
  created_at timestamptz not null default now()
);
create index waitlist_created on public.waitlist(created_at);
alter table public.waitlist enable row level security;  -- server only

-- Called by the website without signing in. Never says whether an address was already there. The
-- hourly cap keeps a script from filling the table.
create or replace function public.join_waitlist(email text, language text default 'en') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.waitlist w where w.created_at > now() - interval '1 hour') >= 500 then
    raise exception 'busy';
  end if;
  insert into public.waitlist as w (email, language) values (lower(btrim(join_waitlist.email)), join_waitlist.language)
    on conflict on constraint waitlist_pkey do nothing;
exception when check_violation or not_null_violation then
  raise exception 'bad_email';
end $$;
revoke all on function public.join_waitlist(text, text) from public;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
