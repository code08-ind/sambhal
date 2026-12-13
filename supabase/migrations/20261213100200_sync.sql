-- Sync: docs/02_DB_DESIGN.md section 7 and docs/03_API_DESIGN.md section 4.
-- The Edge Functions sync-push and sync-pull check auth, input and app version, then call these
-- functions once per request. Both run with the caller's rights, so row-level security applies.

-- Sequence numbers in commit order -------------------------------------------------------------
-- Not in the doc: without this, two writes can take seq 100 and 101 but commit 101 first; a device
-- pulling in between moves its cursor to 101 and never sees 100. The lock is held until the writing
-- transaction ends, so seq order is commit order. It serialises synced writes: fine at launch scale;
-- revisit if write volume grows (see 02_DB_DESIGN.md section 12.1).
create or replace function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7262651);  -- one fixed key for all synced tables
  new.updated_at := least(coalesce(new.updated_at, now()), now());
  new.server_seq := nextval('public.sync_seq');
  new.updated_by := auth.uid();
  return new;
end $$;

-- Free-plan limit on items backed up to the cloud (01_PRD.md: items.cloud_limit)
create or replace function public.item_cloud_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$
  select case p when 'free' then 100 else null end
$$;

-- Columns a device may send, per table (never server_seq or updated_by)
create or replace function public.sync_columns(t text) returns text[]
language sql stable set search_path = '' as $$
  select case
    when t = 'profiles' then array['display_name', 'language', 'ui_mode', 'theme', 'time_zone',
                                   'quiet_start', 'quiet_end', 'reminder_defaults', 'updated_at']
    else (select array_agg(column_name::text order by ordinal_position)
          from information_schema.columns
          where table_schema = 'public' and table_name = t
            and column_name not in ('server_seq', 'updated_by'))
  end
$$;

-- Push --------------------------------------------------------------------------------------------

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
  my_plan public.plan_code;
  lim int;
  live int;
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
            select case when e.expires_at is null or e.expires_at > now() then e.plan else 'free' end
              into my_plan from public.entitlements e where e.user_id = auth.uid();
            lim := public.item_cloud_limit(coalesce(my_plan, 'free'));
            if lim is not null then
              select count(*) into live from public.items i
                join public.vaults v on v.id = i.vault_id
                where v.owner_id = auth.uid() and i.deleted_at is null;
              if live >= lim then
                rejected := rejected || jsonb_build_object('table', t, 'id', row_id, 'code', 'plan_required',
                  'message', format('The free plan backs up %s items', lim),
                  'details', jsonb_build_object('entitlement', 'items.cloud_limit', 'limit', lim));
                exit;
              end if;
            end if;
          end if;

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
          if r ? 'vault_id' and (r->>'vault_id')::uuid is distinct from (cur->>'vault_id')::uuid then
            raise exception 'vault_id cannot be changed; use item-move' using errcode = '42501';
          end if;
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

-- Pull --------------------------------------------------------------------------------------------

-- The caller's own membership rows, including ones they were removed from (RLS hides those)
create or replace function public.my_memberships() returns table (vault_id uuid, server_seq bigint, removed boolean)
language sql stable security definer set search_path = '' as $$
  select m.vault_id, m.server_seq, m.deleted_at is not null
  from public.vault_members m where m.user_id = auth.uid()
$$;

-- Rows after `since` in the caller's vaults, oldest first, up to `lim`.
-- With `only_vault`, returns that one vault from the start (used after joining a vault).
create or replace function public.sync_pull(since bigint, lim int default 500, only_vault uuid default null)
returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  vaults uuid[];
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  lim := least(greatest(coalesce(lim, 500), 1), 1000);
  since := greatest(coalesce(since, 0), 0);

  select coalesce(array_agg(m.vault_id), '{}') into vaults from public.my_memberships() m where not m.removed;
  if only_vault is not null then
    if not only_vault = any(vaults) then
      raise exception 'not a member of this vault' using errcode = '42501';
    end if;
    vaults := array[only_vault];
  end if;

  with candidates as (
    (select 'vaults' t, x.server_seq s, to_jsonb(x) r from public.vaults x
       where x.id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'vault_members', x.server_seq, to_jsonb(x) from public.vault_members x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'profiles', x.server_seq, to_jsonb(x) from public.profiles x
       where x.server_seq > since
         and (only_vault is null or x.id in (select m.user_id from public.vault_members m where m.vault_id = only_vault))
       order by x.server_seq limit lim + 1)
    union all
    (select 'items', x.server_seq, to_jsonb(x) from public.items x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'documents', x.server_seq, to_jsonb(x) from public.documents x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'coverages', x.server_seq, to_jsonb(x) from public.coverages x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'renewals', x.server_seq, to_jsonb(x) from public.renewals x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'service_events', x.server_seq, to_jsonb(x) from public.service_events x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'claims', x.server_seq, to_jsonb(x) from public.claims x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
    union all
    (select 'claim_events', x.server_seq, to_jsonb(x) from public.claim_events x
       where x.vault_id = any(vaults) and x.server_seq > since order by x.server_seq limit lim + 1)
  ),
  ranked as (select t, s, r, row_number() over (order by s) n from candidates),
  page as (select * from ranked where n <= lim)
  select jsonb_build_object(
    'rows', coalesce((select jsonb_object_agg(t, rows) from
              (select t, jsonb_agg(r order by s) rows from page group by t) g), '{}'::jsonb),
    'next_since', coalesce((select max(s) from page), since),
    'has_more', exists (select 1 from ranked where n > lim),
    'removed_vaults', case when only_vault is null then coalesce(
        (select jsonb_agg(m.vault_id) from public.my_memberships() m where m.removed and m.server_seq > since), '[]')
        else '[]' end,
    'joined_vaults', case when only_vault is null and since > 0 then coalesce(
        (select jsonb_agg(m.vault_id) from public.my_memberships() m where not m.removed and m.server_seq > since), '[]')
        else '[]' end,
    'server_time', now()
  ) into result;

  return result;
end $$;

revoke all on function public.sync_push(jsonb), public.sync_pull(bigint, int, uuid), public.my_memberships() from public, anon;
grant execute on function public.sync_push(jsonb), public.sync_pull(bigint, int, uuid), public.my_memberships() to authenticated;
