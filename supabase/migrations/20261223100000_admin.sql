-- The team's admin panel (04_SYSTEM_DESIGN.md section 7a). Everything goes through these functions: each
-- checks that the caller is in `admins` and typed a code from their authenticator app in the last 12
-- hours, and writes down what was changed. None of them returns anybody's things, bills or family.

-- Rows are written in Supabase only (docs/Progress.md): nobody can be made an admin from the panel
create table public.admins (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
create table public.admin_activity (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  email  text not null,  -- kept when the admin goes
  action text not null,
  detail text not null default ''
);
-- Not columns of feedback: its writer can read that
create table public.feedback_handling (
  feedback_id uuid primary key references public.feedback(id) on delete cascade,
  done_at     timestamptz,
  note        text not null default '' check (char_length(note) <= 2000)
);
alter table public.admins enable row level security;
alter table public.admin_activity enable row level security;
alter table public.feedback_handling enable row level security;
revoke all on public.admins, public.admin_activity, public.feedback_handling from public, anon, authenticated, service_role;
create index feedback_newest on public.feedback(created_at desc);

create function public.admin_log_fixed() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'The activity log cannot be changed' using errcode = '42501'; end $$;
create trigger admin_log_fixed before update or delete or truncate on public.admin_activity
  for each statement execute function public.admin_log_fixed();

-- Who may do anything ----------------------------------------------------------------------------------

/* Whether the person signed in is on the team, so the page can ask for the code. Says nothing else. */
create function public.admin_is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create function public.admin_check() returns void
language plpgsql stable security definer set search_path = '' as $$
declare typed bigint;
begin
  select max((m->>'timestamp')::bigint) into typed
    from jsonb_array_elements(case jsonb_typeof(auth.jwt()->'amr') when 'array' then auth.jwt()->'amr' else '[]' end) m
    where m->>'method' = 'totp';
  if not public.admin_is_member() then raise exception 'Not an admin' using errcode = '42501'; end if;
  if coalesce(auth.jwt()->>'aal', '') <> 'aal2' or typed is null
    or typed < extract(epoch from now() - interval '12 hours') then
    raise exception 'Code needed' using errcode = '42501', hint = 'code';
  end if;
end $$;

create function public.admin_wrote(action text, detail text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_activity (email, action, detail)
    select coalesce(u.email, u.phone, u.id::text), admin_wrote.action, left(coalesce(admin_wrote.detail, ''), 300)
    from auth.users u where u.id = auth.uid()
$$;

create function public.admin_enter() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  perform public.admin_wrote('log_in');
end $$;

-- Overview -----------------------------------------------------------------------------------------------

create function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return jsonb_build_object(
    'problems', (select coalesce(jsonb_agg(p), '[]') from public.health_problems() p),
    'feedback_new', (select count(*) from public.feedback f where not exists
      (select 1 from public.feedback_handling h where h.feedback_id = f.id and h.done_at is not null)),
    'metrics', (select coalesce(jsonb_object_agg(d.day, d.numbers), '{}') from (
      select m.day, jsonb_object_agg(m.name, m.value) numbers from public.daily_metrics m
      where m.day > (select max(x.day) from public.daily_metrics x) - 31 group by m.day) d));
end $$;

create function public.admin_activity_list(before bigint default null) returns setof public.admin_activity
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return query select a.* from public.admin_activity a
    where admin_activity_list.before is null or a.id < admin_activity_list.before order by a.id desc limit 50;
end $$;

-- Feedback -----------------------------------------------------------------------------------------------

create function public.admin_feedback(show text default 'new', skip int default 0) returns table (
  id uuid, kind text, message text, reply_email text, app_version text, platform text, os_version text,
  device_model text, language text, has_screenshot boolean, created_at timestamptz, done_at timestamptz,
  note text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.admin_check();
  return query
  select f.id, f.kind, f.message, f.reply_email, f.app_version, f.platform, f.os_version, f.device_model,
    f.language, f.screenshot_key is not null, f.created_at, h.done_at, coalesce(h.note, ''), count(*) over ()
  from public.feedback f left join public.feedback_handling h on h.feedback_id = f.id
  where case admin_feedback.show
    when 'done' then h.done_at is not null
    when 'problems' then h.done_at is null and f.kind in ('bug', 'issue')
    when 'ideas' then h.done_at is null and f.kind = 'idea'
    else h.done_at is null end
  order by f.created_at desc, f.id limit 50 offset greatest(0, admin_feedback.skip);
end $$;

create function public.admin_feedback_save(id uuid, done boolean, note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  about text;
  was boolean;
begin
  perform public.admin_check();
  select left(f.message, 80), h.done_at is not null into about, was from public.feedback f
    left join public.feedback_handling h on h.feedback_id = f.id where f.id = admin_feedback_save.id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  insert into public.feedback_handling as h (feedback_id, done_at, note)
    values (admin_feedback_save.id, case when done then now() end, btrim(admin_feedback_save.note))
    on conflict (feedback_id) do update set note = excluded.note,
      done_at = case when done then coalesce(h.done_at, now()) end;
  -- Not the person's words: the log outlives them
  perform public.admin_wrote(case when was = done then 'feedback_note' when done then 'feedback_done' else 'feedback_open' end,
    admin_feedback_save.id::text);
end $$;

/* Where a message's picture is, for the function that signs its address */
create function public.admin_screenshot(id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return (select f.screenshot_key from public.feedback f where f.id = admin_screenshot.id);
end $$;

-- Waitlist -----------------------------------------------------------------------------------------------

create function public.admin_waitlist(skip int default 0) returns table (
  email text, language text, created_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.admin_check();
  return query select w.email, w.language, w.created_at, count(*) over () from public.waitlist w
    order by w.created_at desc, w.email limit 50 offset greatest(0, admin_waitlist.skip);
end $$;

/* All of it in one value: a list of rows would stop at the API's 1,000 */
create function public.admin_waitlist_download() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare everyone jsonb;
begin
  perform public.admin_check();
  select coalesce(jsonb_agg(jsonb_build_object('email', w.email, 'language', w.language, 'created_at', w.created_at)
    order by w.created_at), '[]') into everyone from public.waitlist w;
  perform public.admin_wrote('waitlist_download', jsonb_array_length(everyone)::text);
  return everyone;
end $$;

create function public.admin_waitlist_remove(email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  delete from public.waitlist w where w.email = admin_waitlist_remove.email;
  -- Without the address: they asked to be forgotten
  if found then perform public.admin_wrote('waitlist_remove'); end if;
end $$;

-- App releases ------------------------------------------------------------------------------------------

create function public.version_number(v text) returns int[]
language sql immutable set search_path = '' as $$
  select case when v ~ '^\d{1,6}\.\d{1,6}\.\d{1,6}$' then string_to_array(v, '.')::int[] end
$$;

/* Phones used in the last 30 days that would have to update */
create function public.admin_older_phones(platform text, version text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return (select count(*) from public.devices d where d.platform = admin_older_phones.platform
    and d.last_seen_at > now() - interval '30 days'
    and public.version_number(d.app_version) < public.version_number(admin_older_phones.version));
end $$;

create function public.admin_release_save(platform text, latest text, oldest text, notes_en text, notes_hi text, store_url text)
returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare was public.app_releases;
begin
  perform public.admin_check();
  if public.version_number(latest) is null or public.version_number(oldest) is null
    -- Or nobody could use the app: there would be nothing to update to
    or public.version_number(oldest) > public.version_number(latest) then
    raise exception 'bad_version' using errcode = '22023';
  end if;
  if nullif(btrim(admin_release_save.store_url), '') is not null and btrim(admin_release_save.store_url) !~ '^https://' then
    raise exception 'bad_link' using errcode = '22023';
  end if;
  select * into was from public.app_releases r where r.platform = admin_release_save.platform;
  insert into public.app_releases as r (platform, latest_version, min_supported_version, notes_en, notes_hi, store_url)
    values (admin_release_save.platform, latest, oldest, btrim(admin_release_save.notes_en), btrim(admin_release_save.notes_hi),
      nullif(btrim(admin_release_save.store_url), ''))
    on conflict (platform) do update set latest_version = excluded.latest_version,
      min_supported_version = excluded.min_supported_version, notes_en = excluded.notes_en, notes_hi = excluded.notes_hi,
      store_url = excluded.store_url,
      released_at = case when r.latest_version = excluded.latest_version then r.released_at else now() end;
  perform public.admin_wrote('release', format('%s: %s, oldest %s (was %s, oldest %s)', admin_release_save.platform, latest,
    oldest, coalesce(was.latest_version, '-'), coalesce(was.min_supported_version, '-')));
end $$;

-- News on Home -----------------------------------------------------------------------------------------

create function public.admin_notices() returns setof public.notices
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return query select n.* from public.notices n order by n.starts_at desc limit 50;
end $$;

create function public.admin_notice_add(kind text, title_en text, title_hi text, body_en text, body_hi text, page text,
  starts_at timestamptz, ends_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.admin_check();
  insert into public.notices (kind, title_en, title_hi, body_en, body_hi, page, starts_at, ends_at)
    values (admin_notice_add.kind, btrim(admin_notice_add.title_en), btrim(admin_notice_add.title_hi),
      btrim(admin_notice_add.body_en), btrim(admin_notice_add.body_hi), nullif(admin_notice_add.page, ''),
      admin_notice_add.starts_at, admin_notice_add.ends_at);
  perform public.admin_wrote('notice_add', admin_notice_add.title_en);
end $$;

/* Takes one off Home now. One that never started goes; one that people saw stays in the list. */
create function public.admin_notice_end(id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare title text;
begin
  perform public.admin_check();
  delete from public.notices n where n.id = admin_notice_end.id and n.starts_at >= now() returning n.title_en into title;
  if title is null then
    update public.notices n set ends_at = now() where n.id = admin_notice_end.id and n.ends_at > now()
      returning n.title_en into title;
  end if;
  if title is not null then perform public.admin_wrote('notice_end', title); end if;
end $$;

-- Service numbers and usual warranties -----------------------------------------------------------------

create function public.admin_centres() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return (select coalesce(jsonb_agg(to_jsonb(c) order by lower(c.brand), c.city nulls first, c.name), '[]')
    from public.service_centres c);
end $$;

/* `checked`: somebody called it or saw it on the brand's own page today. A changed number that isn't
   checked again is no longer shown in the app. */
create function public.admin_centre_save(id int, brand text, city text, name text, address text, phone text, whatsapp text,
  url text, checked boolean) returns int
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  saved int;
  tel constant text := nullif(btrim(admin_centre_save.phone), '');
  wa constant text := nullif(btrim(admin_centre_save.whatsapp), '');
  today constant date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform public.admin_check();
  if coalesce(btrim(admin_centre_save.brand), '') = '' then raise exception 'no_brand' using errcode = '22023'; end if;
  if admin_centre_save.id is null then
    insert into public.service_centres (brand, city, name, address, phone, whatsapp, url, verified_at)
      values (btrim(admin_centre_save.brand), nullif(btrim(admin_centre_save.city), ''), nullif(btrim(admin_centre_save.name), ''),
        nullif(btrim(admin_centre_save.address), ''), tel, wa, nullif(btrim(admin_centre_save.url), ''), case when checked then today end)
      returning id into saved;
  else
    update public.service_centres c set brand = btrim(admin_centre_save.brand), city = nullif(btrim(admin_centre_save.city), ''),
      name = nullif(btrim(admin_centre_save.name), ''), address = nullif(btrim(admin_centre_save.address), ''),
      phone = tel, whatsapp = wa, url = nullif(btrim(admin_centre_save.url), ''),
      verified_at = case when checked then today
        when c.phone is not distinct from tel and c.whatsapp is not distinct from wa then c.verified_at end
      where c.id = admin_centre_save.id returning c.id into saved;
    if saved is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  perform public.admin_wrote(case when checked then 'centre_check' else 'centre_save' end,
    concat_ws(', ', btrim(admin_centre_save.brand), nullif(btrim(admin_centre_save.city), ''), tel, wa));
  return saved;
end $$;

create function public.admin_centre_delete(id int) returns void
language plpgsql security definer set search_path = '' as $$
declare gone public.service_centres;
begin
  perform public.admin_check();
  delete from public.service_centres c where c.id = admin_centre_delete.id returning c.* into gone;
  if gone.id is not null then
    perform public.admin_wrote('centre_delete', concat_ws(', ', gone.brand, gone.city, gone.phone, gone.whatsapp));
  end if;
end $$;

create function public.admin_warranties() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_check();
  return (select coalesce(jsonb_agg(to_jsonb(d) order by d.category, d.brand nulls first, d.part_name nulls first), '[]')
    from public.warranty_defaults d);
end $$;

create function public.admin_warranty_save(id int, category text, brand text, part_name text, months int, source_note text)
returns int language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  saved int;
  b constant text := nullif(btrim(admin_warranty_save.brand), '');
  p constant text := nullif(btrim(admin_warranty_save.part_name), '');
begin
  perform public.admin_check();
  if coalesce(btrim(admin_warranty_save.category), '') = '' then raise exception 'no_category' using errcode = '22023'; end if;
  if admin_warranty_save.id is null then
    insert into public.warranty_defaults (category, brand, part_name, months, source_note)
      values (btrim(admin_warranty_save.category), b, p, admin_warranty_save.months, nullif(btrim(admin_warranty_save.source_note), ''))
      returning id into saved;
  else
    update public.warranty_defaults d set category = btrim(admin_warranty_save.category), brand = b, part_name = p,
      months = admin_warranty_save.months, source_note = nullif(btrim(admin_warranty_save.source_note), '')
      where d.id = admin_warranty_save.id returning d.id into saved;
    if saved is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  perform public.admin_wrote('warranty_save', concat_ws(', ', btrim(admin_warranty_save.category), b, p,
    admin_warranty_save.months || ' months'));
  return saved;
end $$;

create function public.admin_warranty_delete(id int) returns void
language plpgsql security definer set search_path = '' as $$
declare gone public.warranty_defaults;
begin
  perform public.admin_check();
  delete from public.warranty_defaults d where d.id = admin_warranty_delete.id returning d.* into gone;
  if gone.id is not null then
    perform public.admin_wrote('warranty_delete', concat_ws(', ', gone.category, gone.brand, gone.part_name));
  end if;
end $$;

-- Only for people signed in; admin_check does the rest. The two helpers are for the functions above.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\_%' or p.proname = 'version_number') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
    if f::text not like '%admin_wrote(%' and f::text not like '%admin_check(%' and f::text not like '%admin_log_fixed(%'
      and f::text not like '%version_number(%' then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;
