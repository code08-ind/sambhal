-- Bills forwarded on WhatsApp (FR-CAP-10): docs/02_DB_DESIGN.md section 12.4.
-- A forwarded bill waits in forwarded_bills until the user reviews it in the app; it isn't an item
-- until then. Forwarded emails (FR-CAP-6) will use the same table.

alter type public.capture_source add value if not exists 'whatsapp';

create table public.forwarded_bills (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  channel     text not null check (channel in ('whatsapp', 'email')),
  title       text check (char_length(title) <= 120),       -- caption, file name or first line
  body        text check (char_length(body) <= 4000),       -- caption or message text
  file_name   text check (char_length(file_name) <= 200),
  mime_type   text check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  media_id    text,                                         -- Meta's id; the file can be fetched for 7 days
  file_key    text,                                         -- in R2, once file storage exists
  state       text not null default 'new' check (state in ('new', 'saved', 'discarded')),
  item_id     uuid,                                         -- no foreign key: the item may sync later
  received_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  check (body is not null or mime_type is not null)
);
create index forwarded_bills_new on public.forwarded_bills(user_id, received_at desc) where state = 'new';
alter table public.forwarded_bills enable row level security;
grant select, update (state, item_id) on public.forwarded_bills to authenticated;
create policy forwarded_bills_read on public.forwarded_bills for select to authenticated
  using (user_id = (select auth.uid()));
create policy forwarded_bills_update on public.forwarded_bills for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- One WhatsApp account per user and one user per WhatsApp account. wa_user_id is Meta's
-- business-scoped user id: webhooks always carry it, while the phone number can be missing for
-- people with a WhatsApp username. A recycled phone number gets a new id, so it never matches here.
create table public.whatsapp_links (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  wa_user_id text not null unique,
  phone      text check (phone ~ '^\d{6,15}$'),             -- digits only; shown (masked) in Settings
  linked_at  timestamptz not null default now()
);
alter table public.whatsapp_links enable row level security;
grant select, delete on public.whatsapp_links to authenticated;
create policy whatsapp_links_read on public.whatsapp_links for select to authenticated
  using (user_id = (select auth.uid()));
create policy whatsapp_links_unlink on public.whatsapp_links for delete to authenticated
  using (user_id = (select auth.uid()));

-- Server only (RLS on, no policies) -------------------------------------------------------------

create table public.whatsapp_link_codes (
  code       text primary key,
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes'
);
alter table public.whatsapp_link_codes enable row level security;

-- Message ids already handled, because Meta sends a message again when it doesn't get a quick 200.
-- Says nothing about who sent it unless the sender is linked.
create table public.whatsapp_messages (
  wamid       text primary key,
  user_id     uuid references public.profiles(id) on delete cascade,
  outcome     text not null,
  received_at timestamptz not null default now()
);
create index whatsapp_messages_user on public.whatsapp_messages(user_id);
create index whatsapp_messages_received on public.whatsapp_messages(received_at);
alter table public.whatsapp_messages enable row level security;

-- Limits ------------------------------------------------------------------------------------------

-- Forwarded bills a month, email and WhatsApp together (01_PRD.md: inbound.monthly)
create or replace function public.inbound_monthly_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 10 else null end
$$;

create or replace function public.current_plan(uid uuid) returns public.plan_code
language sql stable set search_path = '' as $$
  select coalesce((select e.plan from public.entitlements e
    where e.user_id = uid and (e.expires_at is null or e.expires_at > now())), 'free'::public.plan_code)
$$;

-- The month quotas count in, on India time
create or replace function public.usage_month() returns date
language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'Asia/Kolkata')::date
$$;

-- For the app -------------------------------------------------------------------------------------

-- A fresh one-time code for the caller; replaces their earlier one
create or replace function public.new_whatsapp_link_code() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- no I, L, O, 0 or 1
  bytes bytea;
  new_code text;
  ends timestamptz;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  delete from public.whatsapp_link_codes c where c.user_id = auth.uid() or c.expires_at < now();
  for attempt in 1 .. 5 loop
    bytes := extensions.gen_random_bytes(6);
    select string_agg(substr(letters, get_byte(bytes, i) % length(letters) + 1, 1), '')
      into new_code from generate_series(0, 5) i;
    insert into public.whatsapp_link_codes (code, user_id) values (new_code, auth.uid())
      on conflict (code) do nothing returning expires_at into ends;
    if ends is not null then
      return jsonb_build_object('code', new_code, 'expires_at', ends);
    end if;
  end loop;
  raise exception 'could not make a code';
end $$;

create or replace function public.forwarding_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'linked', l.user_id is not null,
    'phone', l.phone,
    'linked_at', l.linked_at,
    'used', coalesce((select c.value from public.usage_counters c
                      where c.user_id = auth.uid() and c.metric = 'inbound' and c.month = public.usage_month()), 0),
    'limit', public.inbound_monthly_limit(public.current_plan(auth.uid())))
  from (select 1) one left join public.whatsapp_links l on l.user_id = auth.uid()
$$;

-- For webhook-whatsapp (service role) ----------------------------------------------------------------

-- Handles one message in one transaction: if anything fails nothing is kept, and Meta's retry starts
-- clean. `msg`: wamid, wa_user_id, phone, received_at, kind ('link', 'unlink', 'bill', 'chat',
-- 'unsupported'), and code, or title, body, file_name, mime_type, media_id.
-- Returns { outcome, language, email } for the reply; outcome 'repeat' means no reply.
create or replace function public.whatsapp_receive(msg jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  sender constant text := msg->>'wa_user_id';
  kind constant text := msg->>'kind';
  uid uuid;
  lim int;
  result text;
  got int;
begin
  insert into public.whatsapp_messages (wamid, outcome) values (msg->>'wamid', 'received')
    on conflict (wamid) do nothing;
  if not found then
    return jsonb_build_object('outcome', 'repeat');
  end if;

  if kind = 'link' then
    delete from public.whatsapp_link_codes c
      using public.profiles p
      where c.code = msg->>'code' and c.expires_at > now() and p.id = c.user_id and p.deleted_at is null
      returning c.user_id into uid;
    if uid is null then
      result := 'bad_code';
    elsif exists (select 1 from public.whatsapp_links l where l.wa_user_id = sender and l.user_id <> uid) then
      result := 'linked_elsewhere';
      uid := null;  -- the reply goes to the sender, who isn't this user
    else
      insert into public.whatsapp_links as l (user_id, wa_user_id, phone) values (uid, sender, msg->>'phone')
        on conflict (user_id) do update
          set wa_user_id = excluded.wa_user_id, phone = excluded.phone, linked_at = now();
      result := 'linked';
    end if;
  else
    select l.user_id into uid from public.whatsapp_links l
      join public.profiles p on p.id = l.user_id and p.deleted_at is null
      where l.wa_user_id = sender;
    if uid is null then
      result := 'not_linked';
    elsif kind = 'unlink' then
      delete from public.whatsapp_links l where l.user_id = uid;
      result := 'unlinked';
    elsif kind in ('chat', 'unsupported') then
      result := kind;
    elsif not coalesce((select c.granted from public.consents c
                        where c.user_id = uid and c.purpose = 'email_ingest'
                        order by c.created_at desc limit 1), false) then
      result := 'consent_off';
    else
      lim := public.inbound_monthly_limit(public.current_plan(uid));
      insert into public.usage_counters as u (user_id, month, metric, value)
        values (uid, public.usage_month(), 'inbound', 1)
        on conflict (user_id, month, metric) do update set value = u.value + 1
          where lim is null or u.value < lim;
      get diagnostics got = row_count;
      if got = 0 then
        result := 'quota';
      else
        insert into public.forwarded_bills
            (user_id, channel, title, body, file_name, mime_type, media_id, received_at)
          values (uid, 'whatsapp', msg->>'title', msg->>'body', msg->>'file_name', msg->>'mime_type',
                  msg->>'media_id', coalesce((msg->>'received_at')::timestamptz, now()));
        result := 'saved';
      end if;
    end if;
  end if;

  update public.whatsapp_messages m set outcome = result, user_id = uid where m.wamid = msg->>'wamid';
  return jsonb_build_object('outcome', result,
    'language', (select p.language from public.profiles p where p.id = uid),
    'email', case when result = 'linked' then (select p.email from public.profiles p where p.id = uid) end);
end $$;

revoke all on function public.new_whatsapp_link_code(), public.forwarding_status(),
  public.whatsapp_receive(jsonb), public.current_plan(uuid) from public, anon, authenticated;
grant execute on function public.new_whatsapp_link_code(), public.forwarding_status() to authenticated;
grant execute on function public.whatsapp_receive(jsonb), public.current_plan(uuid) to service_role;
grant select, insert, update, delete on public.forwarded_bills, public.whatsapp_links,
  public.whatsapp_link_codes, public.whatsapp_messages to service_role;
