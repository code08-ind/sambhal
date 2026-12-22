-- What the security review of extra-private things found on the server's side (03_API_DESIGN.md
-- section 14): old sealed copies, readable side copies, the purge, and new recovery codes.

-- 1. Sealed copies made from an old version -------------------------------------------------------
-- As in 20261220100000_sync_merge.sql, plus the `stale_sealed` answer.
create or replace function public.sync_push(changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  ch jsonb;
  t text;
  op text;
  r jsonb;
  row_id uuid;
  base_seq bigint;
  incoming_at timestamptz;
  cur jsonb;
  cols text[];
  col_list text;
  new_seq bigint;
  err_state text;
  err_constraint text;
  applied jsonb := '[]'::jsonb;
  conflicts jsonb := '[]'::jsonb;
  rejected jsonb := '[]'::jsonb;
  dup_id uuid;
  parent uuid;
  lim int;
  base jsonb;
  take text[];
  lost text[];
  newer boolean;
  was_sealed text;
  my_sealed text;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  for ch in select * from jsonb_array_elements(changes) loop
    t := ch->>'table';
    op := ch->>'op';
    r := ch->'row';
    row_id := (r->>'id')::uuid;
    base_seq := coalesce((ch->>'base_seq')::bigint, 0);
    base := case when jsonb_typeof(ch->'base') = 'object' then ch->'base' end;
    incoming_at := least(coalesce((r->>'updated_at')::timestamptz, now()), now());
    r := r || jsonb_build_object('updated_at', incoming_at);

    begin  -- each change in its own subtransaction: one failure never blocks the batch
      if t not in ('profiles', 'items', 'documents', 'coverages', 'renewals', 'service_events', 'claims', 'claim_events')
         or op not in ('upsert', 'delete') or row_id is null then
        rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'invalid_request',
                                                   'message', 'Unknown table or operation');
        continue;
      end if;

      if t = 'profiles' and row_id is distinct from auth.uid() then
        rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'forbidden',
                                                   'message', 'Only your own profile can be changed');
        continue;
      end if;

      for attempt in 1 .. 3 loop
        execute format('select to_jsonb(x) from public.%I x where id = $1', t) using row_id into cur;

        -- New row ---------------------------------------------------------------------------------
        if cur is null then
          if op = 'delete' or t = 'profiles' then
            -- Deleting a row the server never had (or can't show the caller): nothing to do
            rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'not_found',
                                                       'message', 'Row not found');
            exit;
          end if;

          if t = 'items' then
            -- The vault owner's plan counts, whoever adds the item
            if not public.vault_item_room((r->>'vault_id')::uuid) then
              lim := public.item_cloud_limit('free');
              rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'plan_required',
                'message', format('The free plan backs up %s items', lim),
                'details', jsonb_build_object('entitlement', 'items.cloud_limit', 'limit', lim));
              exit;
            end if;
          end if;

          -- The thing it belongs to may have moved to another vault since this device last synced
          parent := case
            when t in ('documents', 'coverages', 'renewals', 'service_events', 'claims') and r->>'item_id' is not null
              then (select i.vault_id from public.items i where i.id = (r->>'item_id')::uuid)
            when t = 'documents' and r->>'renewal_id' is not null
              then (select n.vault_id from public.renewals n where n.id = (r->>'renewal_id')::uuid)
            when t = 'claim_events'
              then (select c.vault_id from public.claims c where c.id = (r->>'claim_id')::uuid)
          end;
          if parent is not null then r := r || jsonb_build_object('vault_id', parent); end if;

          select array_agg(k) into cols from jsonb_object_keys(r) k where k = any(public.sync_columns(t));
          col_list := (select string_agg(quote_ident(c), ', ') from unnest(cols) c);
          execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning server_seq',
                         t, col_list, col_list, t)
            using r || jsonb_build_object('updated_at', incoming_at) into new_seq;
          applied := applied || jsonb_build_object('table', t, 'id', row_id, 'server_seq', new_seq);
          exit;
        end if;

        -- Existing row: decide who wins (section 7) ---------------------------------------------------
        if op = 'upsert' and (cur->>'deleted_at') is not null then
          -- A delete is never undone by an edit
          conflicts := conflicts || jsonb_build_object('table', t, 'id', row_id, 'resolution', 'server_won', 'server_row', cur);
          exit;
        end if;
        -- A sealed copy is all of a thing's private words at once, so the field-by-field merge below can't
        -- help: one made from an older copy (or a lock turned on or off over words this phone hadn't
        -- seen) would drop the other phone's newer edit without a trace. Refused, with the row as it
        -- is now: the phone merges the words itself and seals them again.
        if op = 'upsert' and r ? 'sealed' then
          was_sealed := cur->>'sealed';
          my_sealed := r->>'sealed';
          if my_sealed is distinct from was_sealed and (case
               when base is null then (cur->>'server_seq')::bigint > base_seq
               when not base ? 'sealed' or base->>'sealed' is not distinct from my_sealed then false
               when base->>'sealed' is distinct from was_sealed then true
               else (my_sealed is null or was_sealed is null) and (cur->>'server_seq')::bigint > base_seq
             end) then
            rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'stale_sealed',
              'message', 'Changed since: merge and seal again', 'server_row', cur);
            exit;
          end if;
        end if;
        newer := incoming_at > (cur->>'updated_at')::timestamptz;
        if op = 'upsert' and base is not null then
          -- The device said what it changed: keep other people's changes to the other fields
          select m.take, m.lost into take, lost from public.sync_merge(t, cur, r, base, newer) m;
          if take is null then
            -- Nothing of the device's left to save: lost to later edits, or the server has it already
            -- (the answer to an earlier push never arrived)
            if lost is not null then
              conflicts := conflicts || jsonb_build_object('table', t, 'id', row_id, 'resolution', 'server_won', 'server_row', cur);
            else
              applied := applied || jsonb_build_object('table', t, 'id', row_id, 'server_seq', (cur->>'server_seq')::bigint, 'server_row', cur);
            end if;
            exit;
          end if;
        elsif op = 'upsert' and (cur->>'server_seq')::bigint > base_seq
           and incoming_at <= (cur->>'updated_at')::timestamptz then
          -- Changed on the server since the device last saw it, and the server's edit is newer
          conflicts := conflicts || jsonb_build_object('table', t, 'id', row_id, 'resolution', 'server_won', 'server_row', cur);
          exit;
        end if;

        if op = 'delete' then
          if (cur->>'deleted_at') is not null then
            applied := applied || jsonb_build_object('table', t, 'id', row_id, 'server_seq', (cur->>'server_seq')::bigint);
            exit;
          end if;
          execute format('update public.%I set deleted_at = $1, updated_at = $1 where id = $2 and server_seq = $3 returning server_seq', t)
            using incoming_at, row_id, (cur->>'server_seq')::bigint into new_seq;
        else
          if base is not null then
            cols := take || array['updated_at'];
            r := r || jsonb_build_object('updated_at', greatest(incoming_at, (cur->>'updated_at')::timestamptz));
          else
            select array_agg(k) into cols from jsonb_object_keys(r) k
            where k = any(public.sync_columns(t)) and k not in ('id', 'vault_id', 'created_at', 'deleted_at');
          end if;
          -- vault_id in the change is ignored: the row may have moved (item_move) since this device
          -- last synced, and the edit still counts if the caller can write where it is now
          col_list := (select string_agg(quote_ident(c), ', ') from unnest(cols) c);
          execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where x.id = $2 and x.server_seq = $3 returning x.server_seq',
                         t, col_list, col_list, t)
            using r, row_id, (cur->>'server_seq')::bigint into new_seq;
        end if;

        if new_seq is not null then
          if op = 'upsert' and base is not null then
            -- The row as it is now, so the device has the other person's changes at once
            execute format('select to_jsonb(x) from public.%I x where id = $1', t) using row_id into cur;
            applied := applied || (jsonb_build_object('table', t, 'id', row_id, 'server_seq', new_seq, 'server_row', cur)
              || case when lost is null then '{}'::jsonb else jsonb_build_object('lost', to_jsonb(lost)) end);
          else
            applied := applied || jsonb_build_object('table', t, 'id', row_id, 'server_seq', new_seq);
          end if;
          exit;
        end if;

        -- Nothing updated: either the caller can only read this vault, or the row changed under us
        if t <> 'profiles' and not public.can_write((cur->>'vault_id')::uuid) then
          rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'forbidden',
                                                     'message', 'You can view this vault but not edit it');
          exit;
        end if;
        if attempt = 3 then
          rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'conflict',
                                                     'message', 'Row is changing; try again');
        end if;
      end loop;

    exception when others then
      get stacked diagnostics err_state = returned_sqlstate, err_constraint = constraint_name;
      if err_state = '23505' and err_constraint = 'documents_dedupe' then
        select d.id into dup_id from public.documents d
          where d.vault_id = (r->>'vault_id')::uuid and d.sha256 = r->>'sha256' and d.deleted_at is null;
        rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'duplicate',
          'message', 'This file is already saved', 'details', jsonb_build_object('document_id', dup_id));
      elsif err_state = 'P0001' and sqlerrm = 'must_be_sealed' then
        -- It belongs to an extra-private thing (20261221120000_extra_private.sql): the device keeps
        -- the change and sends it again sealed, with the server's row to merge into
        rejected := rejected || (jsonb_build_object('table', t, 'id', row_id, 'code', 'must_be_sealed',
          'message', 'This belongs to an extra-private thing')
          || case when cur is null then '{}'::jsonb else jsonb_build_object('server_row', cur) end);
      elsif err_state = '42501' or err_state = '23505' then
        -- 23505 on a primary key: the id exists in a vault the caller can't see
        rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'forbidden',
                                                   'message', 'Not allowed in this vault');
      else
        rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'invalid_request',
                                                   'message', sqlerrm, 'details', jsonb_build_object('sqlstate', err_state));
      end if;
    end;
  end loop;

  return jsonb_build_object('applied', applied, 'conflicts', conflicts, 'rejected', rejected);
end $$;

-- 2. Bills forwarded by email or WhatsApp -----------------------------------------------------------
-- A forwarded bill keeps its text and file for 30 days after it is saved to a thing. Once that thing
-- is private, that is a readable copy of it: it goes at once, with what is kept of the email.
create function public.drop_forwarded(item uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.forwarded_bills;
begin
  for b in delete from public.forwarded_bills f where f.item_id = item returning * loop
    insert into public.files_to_delete (file_key) select b.file_key where b.file_key is not null
      on conflict do nothing;
    if b.channel = 'email' then
      insert into public.files_to_delete (file_key)
        select e.raw_key from public.inbound_emails e
        where e.user_id = b.user_id and e.received_at = b.received_at and e.raw_key is not null
        on conflict do nothing;
      -- The message id stays: a mail server that sends the email again must not bring it back
      update public.inbound_emails e set from_addr = '-', subject = null, raw_key = null
        where e.user_id = b.user_id and e.received_at = b.received_at;
      -- Other bills of the same email carry its words too
      update public.forwarded_bills f set title = null, body = null
        where f.user_id = b.user_id and f.channel = 'email' and f.received_at = b.received_at
          and f.mime_type is not null;
    end if;
  end loop;
end $$;
revoke all on function public.drop_forwarded(uuid) from public, anon, authenticated;

create function public.private_item_side_copies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.drop_forwarded(new.id);
  return null;
end $$;
create trigger items_side_copies_insert after insert on public.items
  for each row when (new.sealed is not null) execute function public.private_item_side_copies();
create trigger items_side_copies_update after update on public.items
  for each row when (new.sealed is not null and old.sealed is null)
  execute function public.private_item_side_copies();

-- Saved to a thing that is private already
create function public.forwarded_to_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.item_is_private(new.item_id) then perform public.drop_forwarded(new.item_id); end if;
  return null;
end $$;
create trigger forwarded_bills_private after update of item_id on public.forwarded_bills
  for each row when (new.item_id is not null) execute function public.forwarded_to_private();
revoke all on function public.private_item_side_copies(), public.forwarded_to_private()
  from public, anon, authenticated;

select public.drop_forwarded(i.id) from public.items i where i.sealed is not null;

-- 3. The purge ------------------------------------------------------------------------------------
-- A deleted private row kept its sealed copy for ever, and guard_sealed put its placeholder back over
-- the purge's '-', so the same rows were "blanked" (and synced again) every night.
-- As in 20261219160000_service_records.sql, plus `sealed`.
create or replace function public.blank_deleted_rows(older_than timestamptz) returns int
language plpgsql set search_path = '' as $$
declare
  n int;
  total int := 0;
begin
  insert into public.files_to_delete (file_key)
    select d.file_key from public.documents d where d.deleted_at < older_than and d.upload_state = 'uploaded'
    union select d.thumb_key from public.documents d where d.deleted_at < older_than and d.thumb_key is not null
    union select d.ocr_text_key from public.documents d where d.deleted_at < older_than and d.ocr_text_key is not null
    union select c.kit_file_key from public.claims c where c.deleted_at < older_than and c.kit_file_key is not null
    on conflict do nothing;

  update public.items set name = '-', category = 'other', room = null, brand = null, model = null,
      serial_no = null, purchase_date = null, delivery_date = null, price_paise = null, store_name = null,
      store_gstin = null, order_ref = null, notes = null,
      sealed = null
    where deleted_at < older_than and (name <> '-' or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.documents set file_key = '-', thumb_key = null, ocr_text_key = null, extracted = null,
      sha256 = repeat('0', 64), upload_state = 'pending',
      sealed = null
    where deleted_at < older_than and (file_key <> '-' or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.coverages set part_name = case when kind = 'part_warranty' then '-' end, provider = null,
      policy_no = null, terms_text = null, remind_user_ids = null,
      sealed = null
    where deleted_at < older_than and (provider is not null or policy_no is not null or terms_text is not null
      or remind_user_ids is not null or coalesce(part_name, '-') <> '-' or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.renewals set title = '-', amount_paise = null, provider = null, reference_no = null,
      notes = null, history = '[]', remind_user_ids = null,
      sealed = null
    where deleted_at < older_than and (title <> '-' or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.service_events set summary = '-', cost_paise = null, provider = null, note = null,
      sealed = null
    where deleted_at < older_than and (summary <> '-' or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.claims set fault_text = null, ticket_no = null, kit_file_key = null,
      sealed = null
    where deleted_at < older_than and (fault_text is not null or ticket_no is not null or kit_file_key is not null or sealed is not null);
  get diagnostics n = row_count; total := total + n;

  update public.claim_events set note = null, sealed = null
    where deleted_at < older_than and (note is not null or sealed is not null);
  get diagnostics n = row_count; total := total + n;
  return total;
end $$;

-- 4. A new recovery code ----------------------------------------------------------------------------
-- The same account key, locked with a new code, from a phone that has the key. The person signs in
-- afresh first (a code by email or SMS), so somebody holding an unlocked phone can't quietly change it.
-- The copy for the old code stays a week, in case the new one wasn't written down.
create table public.private_keys_old (
  user_id    uuid not null references public.private_keys(user_id) on delete cascade,
  locked     text not null,
  created_at timestamptz not null default now(),
  until      timestamptz not null default now() + interval '7 days',
  primary key (user_id, locked)
);
alter table public.private_keys_old enable row level security;
revoke all on public.private_keys_old from anon, authenticated;

-- { outcome: 'saved' | 'sign_in' (sign in afresh first) | 'other_key' | 'too_many' }
create function public.private_key_renew(locked text, key_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := auth.uid();
  have public.private_keys;
  signed_in timestamptz;
begin
  if uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select to_timestamp(max((m->>'timestamp')::bigint)) into signed_in
    from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array'
                                   then auth.jwt()->'amr' else '[]' end) m
    where jsonb_typeof(m) = 'object' and m->>'method' is distinct from 'token_refresh';
  if signed_in is null or signed_in < now() - interval '10 minutes' then
    return jsonb_build_object('outcome', 'sign_in');
  end if;
  select * into have from public.private_keys k where k.user_id = uid for update;
  if have.key_id is distinct from private_key_renew.key_id then
    return jsonb_build_object('outcome', 'other_key');
  end if;
  if have.locked = private_key_renew.locked then return jsonb_build_object('outcome', 'saved'); end if;
  if (select count(*) from public.private_keys_old o
      where o.user_id = uid and o.created_at > now() - interval '7 days') >= 5 then
    return jsonb_build_object('outcome', 'too_many');
  end if;
  insert into public.private_keys_old (user_id, locked) values (uid, have.locked)
    on conflict on constraint private_keys_old_pkey do nothing;
  update public.private_keys k set locked = private_key_renew.locked where k.user_id = uid;
  return jsonb_build_object('outcome', 'saved');
end $$;

-- { locked, key_id, older }: older has the copies for codes replaced in the last week
create or replace function public.private_key_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('locked', k.locked, 'key_id', k.key_id, 'older', coalesce(
    (select jsonb_agg(o.locked order by o.created_at desc) from public.private_keys_old o
     where o.user_id = k.user_id and o.until > now()), '[]'))
  from public.private_keys k where k.user_id = auth.uid()
$$;

revoke all on function public.private_key_renew(text, text) from public, anon;
grant execute on function public.private_key_renew(text, text) to authenticated;

-- 22:40 UTC is 04:10 in India
select cron.schedule('old-recovery-codes', '40 22 * * *',
  'delete from public.private_keys_old where until < now()');
