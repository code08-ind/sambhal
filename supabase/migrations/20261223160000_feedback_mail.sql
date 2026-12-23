-- Feedback from the website, by anybody, and an email to the team for every message, from the app or
-- the website (FR-SET-6). 02_DB_DESIGN.md section 12.3.

-- From the website there may be no account
alter table public.feedback alter column user_id drop not null;

/* The website's feedback form. `place` is what it is about: the app or the website. */
create function public.send_feedback(kind text, message text, reply_email text default null,
  language text default 'en', place text default 'app', device text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  reply constant text := nullif(lower(btrim(send_feedback.reply_email)), '');
begin
  if reply !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(reply) > 254 then
    raise exception 'bad_email';
  end if;
  -- One at a time, or many at once would all see room
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('send_feedback', 0));
  if (select count(*) from public.feedback f
      where f.user_id is null and f.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too_many';
  end if;
  insert into public.feedback (kind, message, reply_email, language, platform, device_model)
    values (send_feedback.kind, btrim(send_feedback.message), reply, send_feedback.language,
      case when send_feedback.place = 'website' then 'web' end,
      nullif(left(btrim(send_feedback.device), 80), ''));
end $$;
revoke all on function public.send_feedback(text, text, text, text, text, text) from public;
grant execute on function public.send_feedback(text, text, text, text, text, text) to anon, authenticated;

-- Which messages the team has been emailed. Not a column of feedback: its writer could set that.
create table public.feedback_mail (
  feedback_id uuid primary key references public.feedback(id) on delete cascade,
  sent_at     timestamptz not null default now()
);
create index feedback_mail_sent on public.feedback_mail(sent_at);
alter table public.feedback_mail enable row level security;
revoke all on public.feedback_mail from public, anon, authenticated, service_role;

/* Messages to email, oldest first: all in one email. At most 20 emails a day, so a flood of messages
   can't use up the day's emails, which log-in codes need too. The rest go together the next day. */
create function public.feedback_to_mail() returns setof public.feedback
language sql stable security definer set search_path = '' as $$
  select f.* from public.feedback f
  where not exists (select 1 from public.feedback_mail m where m.feedback_id = f.id)
    and (select count(distinct m.sent_at) from public.feedback_mail m
         where m.sent_at > now() - interval '1 day') < 20
  order by f.created_at, f.id limit 30
$$;
create function public.feedback_mailed(ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.feedback_mail (feedback_id)
    select f.id from public.feedback f where f.id = any(feedback_mailed.ids) on conflict do nothing
$$;
revoke all on function public.feedback_to_mail(), public.feedback_mailed(uuid[]) from public, anon, authenticated;
grant execute on function public.feedback_to_mail(), public.feedback_mailed(uuid[]) to service_role;

select cron.schedule('feedback', '*/5 * * * *', $$select public.call_cron('cron-feedback')$$);
-- With an account it goes with the account; without one, after a year
select cron.schedule('old-feedback', '50 22 * * *',
  $$delete from public.feedback where user_id is null and created_at < now() - interval '1 year'$$);
