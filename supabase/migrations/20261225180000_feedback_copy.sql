-- An email to whoever sent feedback and left an address: their ticket number, and a copy of what they wrote
-- (FR-SET-6; the consumer rules ask for both on a complaint). 02_DB_DESIGN.md section 12.3.
create table public.feedback_copy (
  feedback_id uuid primary key references public.feedback(id) on delete cascade,
  sent_at     timestamptz not null default now()
);
create index feedback_copy_sent on public.feedback_copy(sent_at);
alter table public.feedback_copy enable row level security;
revoke all on public.feedback_copy from public, anon, authenticated, service_role;
-- Not for messages from before this
insert into public.feedback_copy (feedback_id) select id from public.feedback;

/* Who to write to, oldest first. `own`: the address is the confirmed one of the account that wrote.
   Anybody can type anybody's address in the website's form, so only then does the email repeat the
   message; or a stranger could have Sambhal send any words to anyone. For the same reason at most 2 a
   day to one address, and 30 a day in all: log-in codes need the day's emails too. */
create function public.feedback_to_copy() returns table (
  id uuid, kind text, message text, reply_email text, language text, created_at timestamptz, own boolean)
language sql stable security definer set search_path = '' as $$
  with today as (
    select lower(f.reply_email) as email from public.feedback_copy c
      join public.feedback f on f.id = c.feedback_id where c.sent_at > now() - interval '1 day'),
  waiting as (
    select f.*, row_number() over (partition by lower(f.reply_email) order by f.created_at, f.id) as nth
    from public.feedback f
    where f.reply_email is not null
      and not exists (select 1 from public.feedback_copy c where c.feedback_id = f.id))
  select w.id, w.kind, w.message, w.reply_email, w.language, w.created_at,
    exists (select 1 from auth.users u where u.id = w.user_id and u.email_confirmed_at is not null
      and lower(u.email) = lower(w.reply_email))
  from waiting w
  where w.nth + (select count(*) from today t where t.email = lower(w.reply_email)) <= 2
  order by w.created_at, w.id
  limit least(10, greatest(0, 30 - (select count(*) from today)))
$$;
create function public.feedback_copied(id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.feedback_copy (feedback_id)
    select f.id from public.feedback f where f.id = feedback_copied.id on conflict do nothing
$$;
revoke all on function public.feedback_to_copy(), public.feedback_copied(uuid) from public, anon, authenticated;
grant execute on function public.feedback_to_copy(), public.feedback_copied(uuid) to service_role;
