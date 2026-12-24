-- Create account asks this first, so that an email or number that has an account gets no code at all
-- (03_API_DESIGN.md section 3). The auth server can't say it: asked for a code, it sends one.
-- Whether an address has an account could be found out before too (Log in says "no account"), but each
-- question then sent a mail and was limited by the auth server. So this has a limit of its own.
create table public.account_checks (
  id       bigint      generated always as identity primary key,
  who      text        not null,  -- the caller's internet address, hashed: only to count
  asked_at timestamptz not null default now()
);
create index account_checks_who on public.account_checks (who, asked_at);
alter table public.account_checks enable row level security;  -- server only
revoke all on public.account_checks from public, anon, authenticated;

-- 'yes', 'no', or 'wait': 30 questions in 10 minutes from one internet address, which many phones on one
-- mobile network may share. An address whose first code was never typed has no account yet.
create function public.account_taken(address text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  -- Cloudflare's own word for the caller; x-forwarded-for can be made up, its last entry can't
  me text := encode(sha256(convert_to(coalesce(
    h->>'cf-connecting-ip', trim(split_part(h->>'x-forwarded-for', ',', -1)), ''), 'utf8')), 'hex');
  a text := lower(trim(coalesce(address, '')));
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('account_taken' || me));
  if (select count(*) from public.account_checks c
      where c.who = me and c.asked_at > now() - interval '10 minutes') >= 30 then
    return 'wait';
  end if;
  insert into public.account_checks (who) values (me);
  if position('@' in a) > 0 then
    return case when exists (select 1 from auth.users u
      where lower(u.email) = a and u.email_confirmed_at is not null) then 'yes' else 'no' end;
  end if;
  return case when exists (select 1 from auth.users u
    where u.phone = regexp_replace(a, '\D', '', 'g') and u.phone <> ''
      and u.phone_confirmed_at is not null) then 'yes' else 'no' end;
end $$;
revoke execute on function public.account_taken(text) from public;
grant execute on function public.account_taken(text) to anon, authenticated;

select cron.schedule('account-checks', '35 * * * *',
  $$delete from public.account_checks where asked_at < now() - interval '1 hour'$$);
