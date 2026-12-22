-- Two people can change different fields of one thing while one of them is offline, and both changes
-- stay (02_DB_DESIGN.md section 7). A device sends `base`: the fields it changed, as they were before.
-- The server compares three versions (before, the device's, its own) and takes only what the device
-- changed. Where both changed the same field, the later edit wins, as before. Without `base` (the web
-- dashboard, older apps) sync_push works as it did.

-- Fields that only make sense together change together: a start date from one person and an end date
-- from another could be a warranty that ends before it starts. Any other field is on its own.
create or replace function public.sync_field_group(t text, k text) returns text
language sql immutable set search_path = '' as $$
  select case
    when t = 'items' and k in ('status', 'status_changed_at') then 'status'
    when t = 'items' and k in ('price_paise', 'currency') then 'price'
    when t = 'documents' and k in ('file_key', 'thumb_key', 'mime_type', 'bytes', 'pages', 'sha256') then 'file'
    when t = 'documents' and k in ('item_id', 'renewal_id', 'kind') then 'belongs'
    when t = 'documents' and k in ('extracted', 'extracted_by') then 'extracted'
    when t = 'coverages' and k in ('starts_on', 'ends_on') then 'dates'
    when t = 'coverages' and k in ('kind', 'part_name') then 'kind'
    when t = 'renewals' and k in ('due_on', 'last_done_on', 'history') then 'due'
    when t = 'renewals' and k in ('repeat_unit', 'repeat_every') then 'repeat'
    when t = 'claims' and k in ('status', 'closed_on') then 'status'
    when t = 'profiles' and k in ('quiet_start', 'quiet_end') then 'quiet'
    else k
  end
$$;

-- Which columns to take from the device (`take`), and which of its changes lost to a later edit (`lost`).
-- All values go through the table's own types first: '10:00Z' and '10:00+00:00' are the same time.
create or replace function public.sync_merge(t text, cur jsonb, r jsonb, base jsonb, newer boolean,
                                             out take text[], out lost text[])
language plpgsql stable set search_path = '' as $$
declare
  mine jsonb;
  before jsonb;
begin
  execute format('select to_jsonb(jsonb_populate_record(null::public.%I, $1)), to_jsonb(jsonb_populate_record(null::public.%I, $2))', t, t)
    into mine, before using r, r || base;
  with f as (
    select k, public.sync_field_group(t, k) as grp,
           mine->k is distinct from before->k as changed_here,
           cur->k is distinct from before->k as changed_there,
           mine->k is distinct from cur->k as differs
    from jsonb_object_keys(r) k
    where k = any(public.sync_columns(t)) and k not in ('id', 'vault_id', 'created_at', 'updated_at', 'deleted_at')
  ), g as (
    select grp, bool_or(changed_there) as there from f
    group by grp having bool_or(changed_here) and bool_or(differs)
  )
  select array_agg(f.k) filter (where not g.there or newer),
         array_agg(f.k) filter (where g.there and not newer and f.changed_here and f.differs)
    into take, lost
    from f join g using (grp);
end $$;

revoke execute on function public.sync_field_group(text, text) from public, anon;
revoke execute on function public.sync_merge(text, jsonb, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.sync_field_group(text, text) to authenticated;
grant execute on function public.sync_merge(text, jsonb, jsonb, jsonb, boolean) to authenticated;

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
