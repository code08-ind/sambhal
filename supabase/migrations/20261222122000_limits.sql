-- Stops for a runaway or hostile client, far above anything real. 03_API_DESIGN.md section 2.4.

-- Calls a minute -------------------------------------------------------------------------------------------

-- One row for each person and kind of call: the minute being counted and the calls in it
create table public.rate_counts (
  user_id uuid        not null references public.profiles(id) on delete cascade,
  what    text        not null,
  since   timestamptz not null,
  calls   int         not null,
  primary key (user_id, what)
);
alter table public.rate_counts enable row level security;  -- only through rate_take
revoke all on public.rate_counts from public, anon, authenticated;

-- Counts one call by the person signed in. 0: go on; otherwise the seconds to wait. A person who calls this
-- by hand only uses up their own.
create function public.rate_take(what text) returns int
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  uid constant uuid := auth.uid();
  own constant int := case rate_take.what
    when 'sync-push' then 60 when 'files-upload-url' then 120
    when 'ai-extract' then 10 when 'ai-ask' then 20 when 'ai-complaint-draft' then 20
    when 'service-centres-near' then 20 when 'whatsapp-link' then 10 when 'message-settings' then 10
    when 'sync-pull' then 300 when 'files-download-url' then 300 when 'forwarded-file' then 60 when 'feedback-screenshot' then 20 end;
  c record;
  r record;
begin
  if uid is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if own is null then raise exception 'Unknown limit' using errcode = '22023'; end if;
  -- Always in this order, so two calls never wait for each other
  for c in select * from (values (1, 'all', 300), (2, rate_take.what, own)) x(nth, kind, most) order by nth loop
    insert into public.rate_counts as k (user_id, what, since, calls) values (uid, c.kind, now(), 1)
      on conflict (user_id, what) do update set
        since = case when k.since > now() - interval '1 minute' then k.since else now() end,
        calls = case when k.since > now() - interval '1 minute' then least(k.calls, c.most) + 1 else 1 end
      returning k.calls, k.since into r;
    if r.calls > c.most then
      return greatest(1, ceil(extract(epoch from r.since + interval '1 minute' - now())))::int;
    end if;
  end loop;
  return 0;
end $$;
revoke all on function public.rate_take(text) from public, anon;
grant execute on function public.rate_take(text) to authenticated;

-- Rows a day -----------------------------------------------------------------------------------------------

-- Feedback and choices are written straight to their tables. The time is the server's: it is what the count
-- goes by, and for a consent it is the proof.
create function public.guard_daily_rows() returns trigger
language plpgsql set search_path = '' as $$
declare many boolean;
begin
  if current_user <> 'authenticated' then return new; end if;
  new.created_at := now();
  -- One at a time for a person, or many at once would all see room
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(tg_table_name || new.user_id, 0));
  execute format('select count(*) >= $2 from public.%I where user_id = $1 and created_at > now() - interval ''1 day''',
    tg_table_name) using new.user_id, tg_argv[0]::int into many;
  if many then raise exception 'too_many' using errcode = '54000'; end if;
  return new;
end $$;
create trigger feedback_daily_rows before insert on public.feedback
  for each row execute function public.guard_daily_rows(50);
create trigger consents_daily_rows before insert on public.consents
  for each row execute function public.guard_daily_rows(100);

-- Rows in a vault ------------------------------------------------------------------------------------------

-- As before, with a table's own number if its trigger gives one. A document can hold 30,000 letters of read
-- text: 10,000 of them would fill the free plan's database from one account. What is there stays.
create or replace function public.guard_vault_rows() returns trigger
language plpgsql set search_path = '' as $$
declare
  most constant int := coalesce(tg_argv[0]::int, 10000);
  many boolean;
begin
  if current_user = 'authenticated' then
    execute format('select count(*) >= $2 from (select 1 from public.%I where vault_id = $1 limit $2) x', tg_table_name)
      using new.vault_id, most into many;
    if many then raise exception 'This vault is full' using errcode = '54000'; end if;
  end if;
  return new;
end $$;
drop trigger documents_vault_rows on public.documents;
create trigger documents_vault_rows before insert on public.documents
  for each row execute function public.guard_vault_rows(3000);
