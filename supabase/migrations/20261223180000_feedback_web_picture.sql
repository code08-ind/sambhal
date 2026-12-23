-- A screenshot with feedback from the website, where there may be no account (FR-SET-6). send_feedback
-- now answers with the message's id: nobody else can know it, so it is the right to add one picture.
drop function public.send_feedback(text, text, text, text, text, text);
create function public.send_feedback(kind text, message text, reply_email text default null,
  language text default 'en', place text default 'app', device text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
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
      nullif(left(btrim(send_feedback.device), 80), ''))
    returning id into made;
  return made;
end $$;
revoke all on function public.send_feedback(text, text, text, text, text, text) from public;
grant execute on function public.send_feedback(text, text, text, text, text, text) to anon, authenticated;

/* Where the picture of a message without an account goes, for feedback-screenshot. Soon after the message
   and only one; at most 20 a day from everybody together, because each can be 5 MB. */
create function public.feedback_web_picture(id uuid, file_key text) returns text
language plpgsql security definer set search_path = '' as $$
declare f public.feedback;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('feedback_web_picture', 0));
  select x.* into f from public.feedback x
    where x.id = feedback_web_picture.id and x.user_id is null and x.created_at > now() - interval '15 minutes';
  if f.id is null then return 'not_found'; end if;
  -- The same picture asked for again: the first answer was lost
  if f.screenshot_key = feedback_web_picture.file_key then return 'ok'; end if;
  if f.screenshot_key is not null then return 'forbidden'; end if;
  if (select count(*) from public.feedback x where x.user_id is null and x.screenshot_key is not null
        and x.created_at > now() - interval '1 day') >= 20 then
    return 'rate_limited';
  end if;
  update public.feedback x set screenshot_key = feedback_web_picture.file_key where x.id = f.id;
  return 'ok';
end $$;
revoke all on function public.feedback_web_picture(uuid, text) from public, anon, authenticated;
grant execute on function public.feedback_web_picture(uuid, text) to service_role;
