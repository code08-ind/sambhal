-- Extra-private things (Stitch Batch 8; 03_API_DESIGN.md section 14; 02_DB_DESIGN.md 12.16).
-- A thing in someone's own vault can be locked on their phones: its words and its bills are encrypted
-- there with a key only their phones and their recovery code can open. The server keeps what reminders
-- need (the kind of thing, coverage kinds and dates), and `sealed`, which it can't read.
--
-- Here: the `sealed` columns, a guard that keeps the words out of the readable columns of a private
-- thing and of everything that belongs to it, the server's copy of the key (locked with the recovery
-- code), and the requests a new phone makes to be sent the key by another of the person's phones.

-- 1. Sealed columns ------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['items', 'coverages', 'documents', 'service_events', 'claims',
                           'claim_events', 'renewals']
  loop
    execute format('alter table public.%I add column sealed text
                      check (sealed is null or (sealed ~ ''^v1\.[A-Za-z0-9_-]+$'' and char_length(sealed) <= 40000))', t);
  end loop;
end $$;

-- Is this thing private? (Deleted things stay as they were: their rows still follow them.)
create function public.item_is_private(item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select i.sealed is not null from public.items i where i.id = item), false)
$$;
revoke all on function public.item_is_private(uuid) from public, anon, authenticated;

-- 2. The guard -----------------------------------------------------------------------------------
-- Words in the readable columns of a row that stays sealed (the same sealed copy): refused, when they
-- come from the app. `came` is the row as it came, `kept` as it will be stored, with the placeholders.
create function public.refuse_readable(op text, was text, now_sealed text, came jsonb, kept jsonb)
returns void language plpgsql stable set search_path = '' as $$
begin
  if op = 'UPDATE' and was is not null and now_sealed is not distinct from was
     and came is distinct from kept and auth.uid() is not null then  -- from the app, not a server job
    raise exception 'must_be_sealed' using errcode = 'P0001',
      hint = 'This belongs to an extra-private thing';
  end if;
end $$;
revoke all on function public.refuse_readable(text, text, text, jsonb, jsonb) from public, anon, authenticated;

-- A private thing's words are only in `sealed`: the readable columns keep placeholders. A row that
-- belongs to a private thing must come sealed, or it is refused, and so is a change that brings words
-- into the readable columns of a sealed row without a new sealed copy (an older app, or a phone that
-- hadn't heard the thing was private: the phone keeps the change and sends it again sealed, so it isn't
-- lost). A private thing stays in its owner's own vault: not in a family vault, and so never seen by
-- anyone else.
create function public.guard_sealed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item uuid;
  came jsonb := to_jsonb(new);
begin
  if tg_table_name = 'items' then
    if new.sealed is not null then
      if (select v.kind from public.vaults v where v.id = new.vault_id) <> 'personal' then
        raise exception 'private_needs_personal' using errcode = 'P0001';
      end if;
      new.name := 'Extra private';
      new.room := null; new.brand := null; new.model := null; new.serial_no := null;
      new.purchase_date := null; new.delivery_date := null; new.price_paise := null;
      new.store_name := null; new.store_gstin := null; new.order_ref := null; new.notes := null;
      perform public.refuse_readable(tg_op, old.sealed, new.sealed, came, to_jsonb(new));
      -- Links to it stop as it becomes private
      if tg_op = 'INSERT' or old.sealed is null then
        update public.share_links set revoked_at = now()
          where item_id = new.id and revoked_at is null;
      end if;
    end if;
    return new;
  end if;

  -- One branch per shape of row: PL/pgSQL looks up a field only when its branch runs
  if tg_table_name = 'claim_events' then
    item := (select c.item_id from public.claims c where c.id = new.claim_id);
  elsif tg_table_name = 'documents' then
    item := coalesce(new.item_id, (select r.item_id from public.renewals r where r.id = new.renewal_id));
  else
    item := new.item_id;
  end if;
  if new.sealed is null then
    if new.deleted_at is null and item is not null and public.item_is_private(item) then
      raise exception 'must_be_sealed' using errcode = 'P0001',
        hint = 'This belongs to an extra-private thing';
    end if;
    return new;
  end if;

  case tg_table_name
    when 'coverages' then
      new.provider := null; new.policy_no := null; new.terms_text := null;
      new.part_name := case when new.kind = 'part_warranty' then 'Extra private' end;
    when 'documents' then
      new.extracted := null; new.extracted_by := null;
    when 'service_events' then
      new.summary := 'Extra private'; new.provider := null; new.note := null; new.cost_paise := null;
    when 'claims' then
      new.fault_text := null; new.ticket_no := null;
    when 'claim_events' then
      new.note := null;
    when 'renewals' then
      new.title := 'Extra private'; new.provider := null; new.reference_no := null;
      new.notes := null; new.amount_paise := null; new.history := '[]'::jsonb;
    else null;
  end case;
  perform public.refuse_readable(tg_op, old.sealed, new.sealed, came, to_jsonb(new));
  return new;
end $$;
revoke all on function public.guard_sealed() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['items', 'coverages', 'documents', 'service_events', 'claims',
                           'claim_events', 'renewals']
  loop
    execute format('create trigger %I_sealed before insert or update on public.%I
                    for each row execute function public.guard_sealed()', t, t);
  end loop;
end $$;

-- 3. Bills: a private bill is stored encrypted, so its size and fingerprint are the encrypted file's.
-- They can change only when the bill becomes private or stops being so, and then the file must be sent
-- again, under a new key. The old file stays until the new one is uploaded, so the backup always has
-- the bill, and is deleted as soon as it is (file_upload_done; cron-files within the hour): a readable
-- copy never outlives the locked one. Its thumbnail and OCR text, readable side copies, go at once. An
-- upload given up later (whose key cron-files deletes) can never take the only copy with it.
create table public.files_retiring (
  file_key    text primary key,
  document_id uuid not null,  -- no foreign key: kept when the document row goes, to delete its file
  created_at  timestamptz not null default now()
);
create index files_retiring_document on public.files_retiring(document_id);
alter table public.files_retiring enable row level security;  -- server only
revoke all on public.files_retiring from anon, authenticated;
grant select, insert, delete on public.files_retiring to service_role;

create function public.retire_files(doc uuid, keys text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  -- Only the keys the document has now, in a vault the caller can change
  select * into d from public.documents x where x.id = doc;
  if d.id is null or not coalesce(public.can_write(d.vault_id), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.files_to_delete (file_key)
    select k from unnest(keys) k where k is not null and k in (d.thumb_key, d.ocr_text_key)
  on conflict do nothing;
  insert into public.files_retiring (file_key, document_id)
    select k, doc from unnest(keys) k where k is not null and k = d.file_key
  on conflict do nothing;
end $$;
revoke all on function public.retire_files(uuid, text[]) from public, anon;
grant execute on function public.retire_files(uuid, text[]) to authenticated;

-- The new file is in: the old one goes
create or replace function public.file_upload_done(doc uuid, key text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.documents d set upload_state = 'uploaded'
    where d.id = doc and d.file_key = key and d.deleted_at is null and d.upload_state <> 'uploaded';
  if not found and not exists (select 1 from public.documents d
      where d.id = doc and d.file_key = key and d.deleted_at is null) then
    return false;
  end if;
  delete from public.file_uploads u where u.document_id = doc and u.file_key = key;
  with done as (
    delete from public.files_retiring r where r.document_id = doc and r.file_key <> key returning r.file_key
  ) insert into public.files_to_delete (file_key) select done.file_key from done on conflict do nothing;
  return true;
end $$;

-- For cron-files: the next files to delete. Uploads given up a day ago join the list first, and old
-- files of bills deleted (or erased) meanwhile. A key a living document uses is never on it.
create or replace function public.files_to_remove(most int default 500) returns setof text
language plpgsql security invoker set search_path = '' as $$
begin
  with stale as (
    delete from public.file_uploads u where u.started_at < now() - interval '1 day' returning u.file_key
  ) insert into public.files_to_delete (file_key) select s.file_key from stale s on conflict do nothing;
  with gone as (
    delete from public.files_retiring r
    where not exists (select 1 from public.documents d where d.id = r.document_id and d.deleted_at is null)
    returning r.file_key
  ) insert into public.files_to_delete (file_key) select g.file_key from gone g on conflict do nothing;
  delete from public.files_to_delete f
    where exists (select 1 from public.documents d
                  where d.file_key = f.file_key and d.upload_state = 'uploaded' and d.deleted_at is null);
  return query select f.file_key from public.files_to_delete f order by f.created_at limit most;
end $$;

create or replace function public.guard_file_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.e2e_encrypted := new.sealed is not null;
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    new.file_key := format('v/%s/d/%s.%s', new.vault_id, new.id, case new.mime_type
      when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end);
    new.upload_state := 'pending';
    new.thumb_key := null;
    new.ocr_text_key := null;
  else
    new.file_key := old.file_key;
    new.mime_type := old.mime_type;
    if new.e2e_encrypted is distinct from old.e2e_encrypted
       and (new.sha256, new.bytes) is distinct from (old.sha256, old.bytes) then
      perform public.retire_files(old.id, array[old.file_key, old.thumb_key, old.ocr_text_key]);
      new.file_key := format('v/%s/d/%s-%s.%s', old.vault_id, old.id,
        left(replace(gen_random_uuid()::text, '-', ''), 12), substring(old.file_key from '\.([a-z]+)$'));
      new.upload_state := 'pending';
      new.thumb_key := null;
      new.ocr_text_key := null;
    else
      new.upload_state := old.upload_state;
      new.thumb_key := old.thumb_key;
      new.ocr_text_key := old.ocr_text_key;
      new.bytes := old.bytes;
      new.sha256 := old.sha256;
    end if;
  end if;
  return new;
end $$;

-- 4. Share links: never for a private thing
create or replace function public.share_link_create(
  item uuid, days int default 7, price boolean default false, service boolean default true,
  serial boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  v uuid;
  token constant text := public.share_token();
  made public.share_links;
begin
  select i.vault_id into v from public.items i where i.id = item and i.deleted_at is null;
  if v is null or public.vault_role(v) is null then raise exception 'not_found'; end if;
  if not public.can_write(v) then raise exception 'forbidden'; end if;
  if public.item_is_private(item) then raise exception 'private'; end if;
  if days is null or days not in (1, 7, 30) then raise exception 'invalid'; end if;
  if (select count(*) from public.share_links s
      where s.created_by = uid and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many';
  end if;
  insert into public.share_links (vault_id, item_id, token_hash, expires_at, created_by,
                                  show_price, show_service, show_serial)
    values (v, item, public.share_token_hash(token), now() + make_interval(days => days), uid,
            coalesce(price, false), coalesce(service, true), coalesce(serial, false))
    returning * into made;
  perform public.family_audit(v, 'item.shared', item);
  return jsonb_build_object('id', made.id, 'token', token, 'expires_at', made.expires_at);
end $$;

-- 5. The server's copy of the key, locked with the recovery code ---------------------------------
create table public.private_keys (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  locked     text not null check (locked ~ '^v1\.[A-Za-z0-9_-]+$' and char_length(locked) <= 200),
  key_id     text not null check (key_id ~ '^[0-9a-f]{16}$'),
  created_at timestamptz not null default now()
);
alter table public.private_keys enable row level security;
-- Only through the functions below
revoke all on public.private_keys from anon, authenticated;

-- { outcome: 'saved' }, or { outcome: 'exists', key_id } when another phone set it up first (then this
-- phone needs the recovery code, or the other phone, to get that key instead)
create function public.private_key_save(locked text, key_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := auth.uid();
  have text;
begin
  if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  insert into public.private_keys as k (user_id, locked, key_id)
    values (uid, private_key_save.locked, private_key_save.key_id)
    on conflict (user_id) do nothing;
  select k.key_id into have from public.private_keys k where k.user_id = uid;
  if have = private_key_save.key_id then return jsonb_build_object('outcome', 'saved'); end if;
  return jsonb_build_object('outcome', 'exists', 'key_id', have);
end $$;

-- { locked, key_id }, or null before it is set up
create function public.private_key_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('locked', k.locked, 'key_id', k.key_id)
  from public.private_keys k where k.user_id = auth.uid()
$$;

-- 6. A new phone asks another of the person's phones for the key -----------------------------------
-- The request holds the new phone's public key; the answer, the key encrypted to it. Neither is any use
-- to the server. Both phones show a number made from the public key, so the person can see that the
-- phone answering sends to the phone in their hand. Requests last 10 minutes.
create table public.key_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users(id) on delete cascade,
  -- Commit, then reveal (03_API_DESIGN.md section 14): the new phone first sends only a hash of its
  -- public key and a random value; the phone with the key answers with its own (the offer); only then
  -- does the new phone reveal its key and value. The number both screens show comes from all four,
  -- so nobody in between, the server included, can make the two numbers match with keys of its own.
  commitment    text not null check (commitment ~ '^[A-Za-z0-9_-]{43}$'),
  offer_public  text check (offer_public ~ '^[A-Za-z0-9_-]{43}$'),
  offer_nonce   text check (offer_nonce ~ '^[A-Za-z0-9_-]{22}$'),
  public_key    text check (public_key ~ '^[A-Za-z0-9_-]{43}$'),
  nonce         text check (nonce ~ '^[A-Za-z0-9_-]{22}$'),
  answer_box    text check (answer_box ~ '^v1\.[A-Za-z0-9_-]+$' and char_length(answer_box) <= 200),
  declined      boolean not null default false,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '10 minutes',
  check (public_key is null or offer_public is not null),
  check (answer_box is null or public_key is not null)
);
create index key_requests_user on public.key_requests(user_id, expires_at);
alter table public.key_requests enable row level security;
revoke all on public.key_requests from anon, authenticated;

create function public.key_request_new(commitment text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := auth.uid();
  made uuid;
begin
  if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not exists (select 1 from public.private_keys k where k.user_id = uid) then
    raise exception 'not_set_up' using errcode = 'P0001';
  end if;
  delete from public.key_requests r where r.expires_at < now() - interval '1 day';
  if (select count(*) from public.key_requests r
      where r.user_id = uid and r.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  insert into public.key_requests (user_id, commitment) values (uid, key_request_new.commitment)
    returning id into made;
  return made;
end $$;

-- For the phones that have the key: requests still waiting, with what each step has brought
create function public.key_requests_open() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'commitment', r.commitment,
                                               'offer_public', r.offer_public, 'public_key', r.public_key,
                                               'nonce', r.nonce, 'created_at', r.created_at)
                            order by r.created_at), '[]')
  from public.key_requests r
  where r.user_id = auth.uid() and r.expires_at > now() and r.answer_box is null and not r.declined
$$;

-- A phone with the key takes the request on: the first one only
create function public.key_request_offer(request uuid, offer_public text, offer_nonce text)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.key_requests r
    set offer_public = key_request_offer.offer_public, offer_nonce = key_request_offer.offer_nonce
    where r.id = request and r.user_id = auth.uid() and r.expires_at > now()
      and r.offer_public is null and not r.declined;
  return found;
end $$;

-- The new phone reveals its key, once there is an offer
create function public.key_request_reveal(request uuid, public_key text, nonce text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.key_requests r
    set public_key = key_request_reveal.public_key, nonce = key_request_reveal.nonce
    where r.id = request and r.user_id = auth.uid() and r.expires_at > now()
      and r.offer_public is not null and r.public_key is null and not r.declined;
  return found;
end $$;

create function public.key_request_answer(request uuid, answer_box text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.key_requests r set answer_box = key_request_answer.answer_box
    where r.id = request and r.user_id = auth.uid() and r.expires_at > now()
      and r.public_key is not null and r.answer_box is null and not r.declined;
  return found;
end $$;

create function public.key_request_decline(request uuid) returns void
language sql security definer set search_path = '' as $$
  update public.key_requests r set declined = true
  where r.id = request and r.user_id = auth.uid() and r.answer_box is null
$$;

-- For the new phone: { state: 'waiting' | 'offered' | 'revealed' | 'answered' | 'declined' | 'expired',
-- offer_public, offer_nonce, answer_box }
create function public.key_request_get(request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'state', case when r.declined then 'declined' when r.answer_box is not null then 'answered'
                    when r.expires_at <= now() then 'expired' when r.public_key is not null then 'revealed'
                    when r.offer_public is not null then 'offered' else 'waiting' end,
      'offer_public', r.offer_public, 'offer_nonce', r.offer_nonce, 'answer_box', r.answer_box)
    from public.key_requests r where r.id = request and r.user_id = auth.uid()),
    jsonb_build_object('state', 'expired'))
$$;

revoke all on function public.private_key_save(text, text), public.private_key_get(),
  public.key_request_new(text), public.key_requests_open(), public.key_request_offer(uuid, text, text),
  public.key_request_reveal(uuid, text, text), public.key_request_answer(uuid, text),
  public.key_request_decline(uuid), public.key_request_get(uuid) from public, anon;
grant execute on function public.private_key_save(text, text), public.private_key_get(),
  public.key_request_new(text), public.key_requests_open(), public.key_request_offer(uuid, text, text),
  public.key_request_reveal(uuid, text, text), public.key_request_answer(uuid, text),
  public.key_request_decline(uuid), public.key_request_get(uuid) to authenticated;
