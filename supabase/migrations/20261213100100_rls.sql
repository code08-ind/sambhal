-- Row-level security: docs/02_DB_DESIGN.md section 5.
-- Every table in public has RLS on. Clients (anon, authenticated) get only what is granted below;
-- everything else is for Edge Functions using the service role.

-- Helpers ------------------------------------------------------------------------------

create or replace function public.vault_role(v uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select role from public.vault_members
  where vault_id = v and user_id = auth.uid() and deleted_at is null
$$;

create or replace function public.can_read(v uuid) returns boolean
language sql stable set search_path = '' as $$ select public.vault_role(v) is not null $$;

create or replace function public.can_write(v uuid) returns boolean
language sql stable set search_path = '' as $$ select public.vault_role(v) in ('owner', 'admin', 'member') $$;

-- Not in the doc: keeps rows in the same vault as the rows they point to, and stops clients
-- moving rows between vaults (moves go through the item-move function, which moves the children too).
-- Arguments are pairs: column name, table it points to.
create or replace function public.guard_vault_scope() returns trigger
language plpgsql set search_path = '' as $$
declare
  ref_id uuid;
  parent_vault uuid;
  i int;
begin
  if tg_op = 'UPDATE' and new.vault_id is distinct from old.vault_id
     and current_user in ('anon', 'authenticated') then
    raise exception 'vault_id cannot be changed; use item-move' using errcode = '42501';
  end if;

  for i in 0 .. (tg_nargs / 2) - 1 loop
    execute format('select ($1).%I', tg_argv[i * 2]) using new into ref_id;
    if ref_id is not null then
      -- Runs with the caller's rights: a parent the caller can't see counts as a mismatch
      execute format('select vault_id from public.%I where id = $1', tg_argv[i * 2 + 1])
        using ref_id into parent_vault;
      if parent_vault is distinct from new.vault_id then
        raise exception '% must be in the same vault', tg_argv[i * 2] using errcode = '23514';
      end if;
    end if;
  end loop;
  return new;
end $$;

create trigger items_vault_scope before insert or update on public.items
  for each row execute function public.guard_vault_scope();
create trigger documents_vault_scope before insert or update on public.documents
  for each row execute function public.guard_vault_scope('item_id', 'items', 'renewal_id', 'renewals');
create trigger coverages_vault_scope before insert or update on public.coverages
  for each row execute function public.guard_vault_scope('item_id', 'items');
create trigger renewals_vault_scope before insert or update on public.renewals
  for each row execute function public.guard_vault_scope('item_id', 'items');
create trigger service_events_vault_scope before insert or update on public.service_events
  for each row execute function public.guard_vault_scope('item_id', 'items', 'document_id', 'documents');
create trigger claims_vault_scope before insert or update on public.claims
  for each row execute function public.guard_vault_scope('item_id', 'items', 'coverage_id', 'coverages');
create trigger claim_events_vault_scope before insert or update on public.claim_events
  for each row execute function public.guard_vault_scope('claim_id', 'claims');

-- Privileges: start from nothing, then grant ----------------------------------------------

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- Inserts and the touch_row trigger draw server_seq as the signed-in user
grant usage on sequence public.sync_seq to authenticated;

-- RLS on every table
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Vault-scoped tables: read as any member, write as owner, admin or member. No delete:
-- clients soft-delete by setting deleted_at.
do $$
declare t text;
begin
  foreach t in array array['items','documents','coverages','renewals','service_events','claims','claim_events']
  loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_read(vault_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_write(vault_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_write(vault_id)) with check (public.can_write(vault_id))', t || '_update', t);
  end loop;
end $$;

-- Profiles: users read and edit themselves, and read co-members of their vaults.
-- Not in the doc: select and update only (the doc's "for all" would let a user delete their profile row).
grant select, update on public.profiles to authenticated;
create policy profiles_self_select on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_comembers on public.profiles for select to authenticated using (
  exists (select 1 from public.vault_members a join public.vault_members b on a.vault_id = b.vault_id
          where a.user_id = auth.uid() and b.user_id = profiles.id
          and a.deleted_at is null and b.deleted_at is null));

-- Not in the doc: vaults are readable by their members; created and renamed through functions.
grant select on public.vaults to authenticated;
create policy vaults_select on public.vaults for select to authenticated using (public.can_read(id));

-- Membership changes go through Edge Functions only (invite, join, leave, change role).
grant select on public.vault_members to authenticated;
create policy members_select on public.vault_members for select to authenticated using (public.can_read(vault_id));

-- Not in the doc: a user can read their own plan and consent history (written by functions).
grant select on public.entitlements, public.consents to authenticated;
create policy entitlements_self on public.entitlements for select to authenticated using (user_id = auth.uid());
create policy consents_self on public.consents for select to authenticated using (user_id = auth.uid());

-- Reference data: readable by any signed-in user.
grant select on public.warranty_defaults, public.service_centres to authenticated;
create policy wd_read on public.warranty_defaults for select to authenticated using (true);
create policy sc_read on public.service_centres for select to authenticated using (true);

-- No client access at all (RLS on, no policies, no grants): vault_invites, reminders, devices,
-- inbound_addresses, inbound_emails, ai_jobs, usage_counters, audit_log, share_links.
