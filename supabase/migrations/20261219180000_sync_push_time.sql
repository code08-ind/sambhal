-- A change sent without updated_at (the web dashboard leaves the time to the server) was saved without
-- moving the row's updated_at. An older edit from a phone that had been offline then looked newer and
-- replaced it. The time now always counts as one of the columns sent. Otherwise as before.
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
        if op = 'upsert' and (cur->>'server_seq')::bigint > base_seq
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
          select array_agg(k) into cols from jsonb_object_keys(r) k
            where k = any(public.sync_columns(t)) and k not in ('id', 'vault_id', 'created_at', 'deleted_at');
          -- vault_id in the change is ignored: the row may have moved (item_move) since this device
          -- last synced, and the edit still counts if the caller can write where it is now
          col_list := (select string_agg(quote_ident(c), ', ') from unnest(cols) c);
          execute format('update public.%I x set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where x.id = $2 and x.server_seq = $3 returning x.server_seq',
                         t, col_list, col_list, t)
            using r || jsonb_build_object('updated_at', incoming_at), row_id, (cur->>'server_seq')::bigint into new_seq;
        end if;

        if new_seq is not null then
          applied := applied || jsonb_build_object('table', t, 'id', row_id, 'server_seq', new_seq);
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
