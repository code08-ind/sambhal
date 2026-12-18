-- Bills forwarded by email (FR-CAP-6): docs/02_DB_DESIGN.md section 12.6. They join WhatsApp's in
-- forwarded_bills. inbound_emails remembers which messages were handled (a mail server sends again
-- when it gets no answer); it keeps no subject or text.

-- For the app -------------------------------------------------------------------------------------

-- The caller's forwarding address (the part before @), made the first time. `fresh` replaces it, and
-- mail to the old one is refused from then on.
create or replace function public.forwarding_address(fresh boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'abcdefghjkmnpqrstuvwxyz23456789';  -- no i, l, o, 0 or 1
  uid uuid;
  stem text;
  home uuid;
  bytes bytea;
  part text;
begin
  select p.id, left(regexp_replace(lower(split_part(coalesce(p.email, ''), '@', 1)), '[^a-z0-9]', '', 'g'), 12)
    into uid, stem from public.profiles p where p.id = auth.uid() and p.deleted_at is null for update;
  if uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if not fresh then
    select a.local_part into part from public.inbound_addresses a where a.user_id = uid;
    if part is not null then return part; end if;
  end if;
  select v.id into home from public.vaults v
    where v.owner_id = uid and v.kind = 'personal' and v.deleted_at is null;
  for attempt in 1 .. 5 loop
    bytes := extensions.gen_random_bytes(6);
    select coalesce(nullif(stem, ''), 'bills') || '.' ||
        string_agg(substr(letters, get_byte(bytes, i) % length(letters) + 1, 1), '' order by i)
      into part from generate_series(0, 5) i;
    if not exists (select 1 from public.inbound_addresses a where a.local_part = part) then
      insert into public.inbound_addresses as a (user_id, local_part, target_vault) values (uid, part, home)
        on conflict (user_id) do update set local_part = excluded.local_part, enabled = true;
      return part;
    end if;
  end loop;
  raise exception 'could not make an address';
end $$;

-- As before, plus the email address
create or replace function public.forwarding_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'linked', l.user_id is not null,
    'phone', l.phone,
    'linked_at', l.linked_at,
    'email_local', (select a.local_part from public.inbound_addresses a where a.user_id = auth.uid() and a.enabled),
    'used', coalesce((select c.value from public.usage_counters c
                      where c.user_id = auth.uid() and c.metric = 'inbound' and c.month = public.usage_month()), 0),
    'limit', public.inbound_monthly_limit(public.current_plan(auth.uid())))
  from (select 1) one left join public.whatsapp_links l on l.user_id = auth.uid()
$$;

-- For webhook-inbound (service role) ------------------------------------------------------------------

-- Handles one email in one transaction. `msg`: to (the part before @), from, message_id, title, body,
-- received_at, files: [{ file_key, file_name, mime_type }]. The Worker has checked that `from` is real.
-- Each file is a bill; with no file the text is one. Returns the outcome: saved, repeat, refused
-- (unknown address or not its owner's email: one answer, so addresses can't be probed), consent_off,
-- quota or empty.
create or replace function public.email_receive(msg jsonb) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  sender constant text := lower(btrim(msg->>'from'));
  files constant jsonb := coalesce(msg->'files', '[]'::jsonb);
  bills constant int := greatest(jsonb_array_length(files), 1);
  at constant timestamptz := coalesce((msg->>'received_at')::timestamptz, now());
  uid uuid;
  mail uuid;
  lim int;
  got int;
  result text;
begin
  select a.user_id into uid from public.inbound_addresses a
    join public.profiles p on p.id = a.user_id and p.deleted_at is null
    where a.local_part = lower(msg->>'to') and a.enabled
      and (sender = lower(p.email) or sender = any(a.allowed_from));
  if uid is null then return 'refused'; end if;

  insert into public.inbound_emails (user_id, message_id, from_addr, received_at)
    values (uid, msg->>'message_id', sender, at)
    on conflict (user_id, message_id) do nothing returning id into mail;
  if mail is null then return 'repeat'; end if;

  if not coalesce((select c.granted from public.consents c
                   where c.user_id = uid and c.purpose = 'email_ingest'
                   order by c.created_at desc limit 1), false) then
    result := 'consent_off';
  elsif jsonb_array_length(files) = 0 and msg->>'body' is null then
    result := 'empty';
  else
    lim := public.inbound_monthly_limit(public.current_plan(uid));
    insert into public.usage_counters as u (user_id, month, metric, value)
      select uid, public.usage_month(), 'inbound', bills where lim is null or bills <= lim
      on conflict (user_id, month, metric) do update set value = u.value + bills
        where lim is null or u.value + bills <= lim;
    get diagnostics got = row_count;
    if got = 0 then
      result := 'quota';
    else
      if jsonb_array_length(files) = 0 then
        insert into public.forwarded_bills (user_id, channel, title, body, received_at)
          values (uid, 'email', msg->>'title', msg->>'body', at);
      else
        insert into public.forwarded_bills (user_id, channel, title, body, file_name, mime_type, file_key, received_at)
          select uid, 'email', msg->>'title', msg->>'body', f->>'file_name', f->>'mime_type', f->>'file_key', at
          from jsonb_array_elements(files) f;
      end if;
      result := 'saved';
    end if;
  end if;
  update public.inbound_emails e
    set state = case result when 'saved' then 'draft_created' else 'rejected' end,
        reject_reason = nullif(result, 'saved')
    where e.id = mail;
  return result;
end $$;

revoke all on function public.forwarding_address(boolean), public.forwarding_status(),
  public.email_receive(jsonb) from public, anon, authenticated;
grant execute on function public.forwarding_address(boolean), public.forwarding_status() to authenticated;
grant execute on function public.email_receive(jsonb) to service_role;
grant select, insert, update, delete on public.inbound_addresses, public.inbound_emails to service_role;
