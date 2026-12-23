-- Log-in codes on WhatsApp cost money for each one (03_API_DESIGN.md section 3), and anybody can ask for one
-- without an account. So they are counted here before each is sent, by number and for everybody together.
create table public.code_sends (
  id      bigint      generated always as identity primary key,
  phone   text        not null,
  sent_at timestamptz not null default now()
);
create index code_sends_phone on public.code_sends (phone, sent_at);
create index code_sends_time on public.code_sends (sent_at);

alter table public.code_sends enable row level security;  -- server only
revoke all on public.code_sends from public, anon, authenticated;

-- Counts one code. 'ok': send it. 'wait': this number had one within the minute. 'number': it had its 5 in
-- 24 hours. 'all': everybody together had 200 in 24 hours (about Rs 27 at Rs 0.136 each).
create function public.code_take(to_phone text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  -- One at a time, so many at once can't all see room for one more
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('code_take'));
  if exists (select 1 from public.code_sends c
             where c.phone = to_phone and c.sent_at > now() - interval '55 seconds') then
    return 'wait';
  end if;
  if (select count(*) from public.code_sends c
      where c.phone = to_phone and c.sent_at > now() - interval '24 hours') >= 5 then
    return 'number';
  end if;
  if (select count(*) from public.code_sends c where c.sent_at > now() - interval '24 hours') >= 200 then
    return 'all';
  end if;
  insert into public.code_sends (phone) values (to_phone);
  return 'ok';
end $$;
revoke execute on function public.code_take(text) from public, anon, authenticated;
grant execute on function public.code_take(text) to service_role;

-- The numbers are kept only as long as they are counted
select cron.schedule('code-sends', '25 * * * *',
  $$delete from public.code_sends where sent_at < now() - interval '24 hours'$$);
