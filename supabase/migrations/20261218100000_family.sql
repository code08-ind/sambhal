-- Family vaults (FR-FAM-1 to 6): docs/02_DB_DESIGN.md section 12.5, docs/03_API_DESIGN.md section 8.
-- The app calls these functions directly. Each one checks the caller, then changes everything in one
-- transaction. Refusals are raised as P0001 with a short code as the message ('vault_full'), which
-- the app turns into words.

-- Who added an item ("Items she added"). Set by the database, never by a device.
alter table public.items add column created_by uuid;
update public.items i set created_by = v.owner_id from public.vaults v where v.id = i.vault_id;

create or replace function public.set_created_by() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by := case when tg_op = 'INSERT' then coalesce(auth.uid(), new.created_by) else old.created_by end;
  return new;
end $$;
create trigger items_created_by before insert or update on public.items
  for each row execute function public.set_created_by();

-- A person is in one family vault at a time, so owns at most one
create unique index vaults_one_family on public.vaults(owner_id) where kind = 'family' and deleted_at is null;

-- Admins see the invites still waiting, never the hash
grant select (id, vault_id, role, created_by, expires_at, created_at) on public.vault_invites to authenticated;
create policy invites_select on public.vault_invites for select to authenticated
  using (used_at is null and expires_at > now() and public.vault_role(vault_id) in ('owner', 'admin'));

-- Rows that moved out of a vault: people in that vault who can't see the new one must drop their copy
create table public.moved_rows (
  from_vault uuid not null references public.vaults(id) on delete cascade,
  table_name text not null check (table_name in ('items', 'renewals')),
  row_id     uuid not null,
  server_seq bigint not null default nextval('public.sync_seq'),
  primary key (from_vault, table_name, row_id)
);
create index moved_rows_seq on public.moved_rows(from_vault, server_seq);
alter table public.moved_rows enable row level security;  -- server only

-- Helpers (not callable by clients) ---------------------------------------------------------------

-- The caller, if signed in and not deleting their account. Locks their profile, so two requests from
-- the same person can't both pass a check.
create or replace function public.family_caller() returns uuid
language plpgsql set search_path = '' as $$
declare uid uuid;
begin
  select p.id into uid from public.profiles p where p.id = auth.uid() and p.deleted_at is null for update;
  if uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  return uid;
end $$;

create or replace function public.family_of(uid uuid) returns uuid
language sql stable set search_path = '' as $$
  select m.vault_id from public.vault_members m join public.vaults v on v.id = m.vault_id
  where m.user_id = uid and m.deleted_at is null and v.kind = 'family' and v.deleted_at is null
$$;

-- Who may create a family vault. Everyone during the closed beta: there is no Family plan to buy yet.
-- At launch, replace the body with: select public.current_plan(uid) = 'family'
create or replace function public.can_own_family(uid uuid) returns boolean
language sql stable set search_path = '' as $$ select uid is not null $$;

-- Locks a live family vault and checks the caller runs it. Returns the caller's role.
create or replace function public.family_admin(v uuid, uid uuid) returns public.member_role
language plpgsql set search_path = '' as $$
declare r public.member_role;
begin
  perform 1 from public.vaults x where x.id = v and x.kind = 'family' and x.deleted_at is null for update;
  select m.role into r from public.vault_members m
    join public.vaults x on x.id = m.vault_id and x.kind = 'family' and x.deleted_at is null
    where m.vault_id = v and m.user_id = uid and m.deleted_at is null;
  if r is null or r not in ('owner', 'admin') then
    raise exception 'forbidden';
  end if;
  return r;
end $$;

create or replace function public.family_audit(v uuid, act text, target uuid, meta jsonb default '{}') returns void
language sql set search_path = '' as $$
  insert into public.audit_log (vault_id, actor_id, action, target_type, target_id, meta)
  values (v, auth.uid(), act, split_part(act, '.', 1), target, meta)
$$;

-- What an invite code is looked up by. Typing it in lower case or without the dash is fine.
create or replace function public.invite_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex')
$$;

-- Takes a person out of a vault and out of everything that names them
create or replace function public.drop_member(v uuid, uid uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.vault_members set deleted_at = now(), managed_by = null where vault_id = v and user_id = uid;
  update public.vault_members set managed_by = null where vault_id = v and managed_by = uid;
  -- Nobody left on the list means everyone again: a reminder must not go silent because someone left
  update public.coverages set remind_user_ids = nullif(array_remove(remind_user_ids, uid), '{}')
    where vault_id = v and uid = any(remind_user_ids);
  update public.renewals set remind_user_ids = nullif(array_remove(remind_user_ids, uid), '{}')
    where vault_id = v and uid = any(remind_user_ids);
  delete from public.vault_invites where vault_id = v and created_by = uid and used_at is null;
end $$;

-- Create and rename ---------------------------------------------------------------------------------

create or replace function public.vault_create(name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  clean constant text := btrim(coalesce(name, ''));
  v uuid;
begin
  if char_length(clean) not between 1 and 60 then raise exception 'bad_name'; end if;
  if not public.can_own_family(uid) then raise exception 'plan_required'; end if;
  if public.family_of(uid) is not null then raise exception 'already_in_family'; end if;
  insert into public.vaults (kind, name, owner_id) values ('family', clean, uid) returning id into v;
  insert into public.vault_members (vault_id, user_id, role) values (v, uid, 'owner');
  perform public.family_audit(v, 'vault.created', v);
  return v;
end $$;

create or replace function public.vault_rename(v uuid, name text) returns void
language plpgsql security definer set search_path = '' as $$
declare clean constant text := btrim(coalesce(name, ''));
begin
  perform public.family_admin(v, public.family_caller());
  if char_length(clean) not between 1 and 60 then raise exception 'bad_name'; end if;
  update public.vaults x set name = clean where x.id = v;
end $$;

-- Invites (FR-FAM-1) ----------------------------------------------------------------------------------

create or replace function public.vault_invite(v uuid, as_role public.member_role default 'member') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  -- no I, L, O, 0 or 1
  uid constant uuid := public.family_caller();
  bytes constant bytea := extensions.gen_random_bytes(10);
  code text;
  made public.vault_invites;
begin
  perform public.family_admin(v, uid);
  if as_role is null or as_role = 'owner' then raise exception 'bad_role'; end if;
  if (select count(*) from public.vault_members m where m.vault_id = v and m.deleted_at is null) >= 6 then
    raise exception 'vault_full';
  end if;
  if (select count(*) from public.audit_log a where a.vault_id = v and a.action = 'invite.created'
        and a.actor_id = uid and a.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_invites';
  end if;
  -- 31^10 codes, each good for one person and 7 days
  select string_agg(substr(letters, get_byte(bytes, i) % length(letters) + 1, 1), '' order by i)
    into code from generate_series(0, 9) i;
  insert into public.vault_invites (vault_id, token_hash, role, created_by)
    values (v, public.invite_hash(code), as_role, uid) returning * into made;
  perform public.family_audit(v, 'invite.created', made.id, jsonb_build_object('role', as_role));
  return jsonb_build_object('id', made.id, 'code', left(code, 5) || '-' || right(code, 5),
                            'role', made.role, 'expires_at', made.expires_at);
end $$;

-- Changes the role an invite gives, so a link already shown or shared matches what the admin picked
create or replace function public.vault_invite_role(invite uuid, as_role public.member_role) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select i.vault_id into v from public.vault_invites i where i.id = invite;
  perform public.family_admin(v, public.family_caller());
  if as_role is null or as_role = 'owner' then raise exception 'bad_role'; end if;
  update public.vault_invites i set role = as_role where i.id = invite and i.used_at is null;
  if not found then raise exception 'invite_used'; end if;
end $$;

create or replace function public.vault_invite_cancel(invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select i.vault_id into v from public.vault_invites i where i.id = invite;
  if v is null then return; end if;  -- gone already
  perform public.family_admin(v, public.family_caller());
  delete from public.vault_invites i where i.id = invite and i.used_at is null;
end $$;

-- The invite behind a code, or the reason it can't be used
create or replace function public.open_invite(code text) returns public.vault_invites
language plpgsql set search_path = '' as $$
declare found_one public.vault_invites;
begin
  select i.* into found_one from public.vault_invites i
    join public.vaults v on v.id = i.vault_id and v.deleted_at is null
    where i.token_hash = public.invite_hash(code);
  if found_one.id is null then raise exception 'invite_not_found'; end if;
  if found_one.used_at is not null then raise exception 'invite_used'; end if;
  if found_one.expires_at <= now() then raise exception 'invite_expired'; end if;
  return found_one;
end $$;

-- What the invited person sees before joining
create or replace function public.vault_invite_preview(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  i constant public.vault_invites := public.open_invite(code);
  mine constant uuid := public.family_of(uid);
begin
  return (select jsonb_build_object(
    'vault_id', v.id,
    'vault_name', v.name,
    'role', i.role,
    'invited_by', (select p.display_name from public.profiles p where p.id = i.created_by),
    'members', (select jsonb_agg(p.display_name order by m.joined_at) from public.vault_members m
                join public.profiles p on p.id = m.user_id where m.vault_id = v.id and m.deleted_at is null),
    'items', (select count(*) from public.items x where x.vault_id = v.id and x.deleted_at is null),
    'state', case when mine = v.id then 'member' when mine is not null then 'other_family' else 'open' end)
    from public.vaults v where v.id = i.vault_id);
end $$;

create or replace function public.vault_join(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  i public.vault_invites := public.open_invite(code);
  mine constant uuid := public.family_of(uid);
begin
  if mine = i.vault_id then return mine; end if;  -- already in: leave the invite for someone else
  if mine is not null then raise exception 'already_in_family'; end if;
  perform 1 from public.vaults v where v.id = i.vault_id for update;  -- one join at a time
  i := public.open_invite(code);  -- someone may have used it while this waited
  if (select count(*) from public.vault_members m where m.vault_id = i.vault_id and m.deleted_at is null) >= 6 then
    raise exception 'vault_full';
  end if;
  insert into public.vault_members as m (vault_id, user_id, role) values (i.vault_id, uid, i.role)
    on conflict (vault_id, user_id) do update
      set role = excluded.role, gets_reminders = true, managed_by = null, joined_at = now(), deleted_at = null;
  update public.vault_invites x set used_by = uid, used_at = now() where x.id = i.id;
  -- Their name is older than the others' last sync: give it a new place in the queue
  update public.profiles p set updated_at = p.updated_at where p.id = uid;
  perform public.family_audit(i.vault_id, 'member.joined', uid, jsonb_build_object('role', i.role));
  return i.vault_id;
end $$;

-- Members (FR-FAM-2, 4, 5, 6) --------------------------------------------------------------------------

-- Null leaves a setting as it is. Everyone can change their own reminders and stop being helped;
-- the rest is for owners and admins. Giving away 'owner' makes the caller an admin.
create or replace function public.vault_member_update(
  v uuid, member uuid, new_role public.member_role default null,
  reminders boolean default null, helped boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  mine public.member_role;
  target public.vault_members;
begin
  if member = uid and new_role is null and helped is not true then
    perform 1 from public.vaults x where x.id = v and x.kind = 'family' and x.deleted_at is null;
    if not found then raise exception 'forbidden'; end if;
  else
    mine := public.family_admin(v, uid);
  end if;
  select m.* into target from public.vault_members m
    where m.vault_id = v and m.user_id = member and m.deleted_at is null for update;
  if target.user_id is null then raise exception 'not_found'; end if;
  if target.role = 'owner' and member <> uid then raise exception 'forbidden'; end if;

  if new_role is not null and new_role <> target.role then
    if member = uid then raise exception 'forbidden'; end if;
    if new_role = 'owner' then
      if mine <> 'owner' then raise exception 'forbidden'; end if;
      if not public.can_own_family(member) then raise exception 'plan_required'; end if;
      update public.vault_members m set role = 'admin' where m.vault_id = v and m.user_id = uid;
      update public.vaults x set owner_id = member where x.id = v;
    end if;
    update public.vault_members m set role = new_role,
        managed_by = case when new_role in ('owner', 'admin') then null else m.managed_by end
      where m.vault_id = v and m.user_id = member;
    if new_role not in ('owner', 'admin') then
      -- No longer runs the vault: can't help anyone, and their open invites stop working
      update public.vault_members m set managed_by = null where m.vault_id = v and m.managed_by = member;
      delete from public.vault_invites i where i.vault_id = v and i.created_by = member and i.used_at is null;
    end if;
    perform public.family_audit(v, 'member.role', member, jsonb_build_object('role', new_role));
  end if;

  if reminders is not null then
    update public.vault_members m set gets_reminders = reminders where m.vault_id = v and m.user_id = member;
  end if;

  if helped is true then
    if member = uid then raise exception 'forbidden'; end if;
    if not exists (select 1 from public.profiles p where p.id = member and p.ui_mode = 'simple') then
      raise exception 'not_simple';
    end if;
    update public.vault_members m set managed_by = uid where m.vault_id = v and m.user_id = member;
    perform public.family_audit(v, 'member.helped', member);
  elsif helped is false then
    update public.vault_members m set managed_by = null where m.vault_id = v and m.user_id = member;
  end if;
end $$;

-- A helper changes the display settings of the person they help (FR-FAM-5). Nothing in that person's
-- own vault is readable this way.
create or replace function public.helped_settings(
  v uuid, member uuid, new_language text default null, new_mode text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid constant uuid := public.family_caller();
begin
  perform public.family_admin(v, uid);
  if not exists (select 1 from public.vault_members m
                 where m.vault_id = v and m.user_id = member and m.managed_by = uid and m.deleted_at is null) then
    raise exception 'forbidden';
  end if;
  update public.profiles p set language = coalesce(new_language, p.language),
      ui_mode = coalesce(new_mode, p.ui_mode), updated_at = now()
    where p.id = member and p.deleted_at is null;
  perform public.family_audit(v, 'member.settings', member);
end $$;

create or replace function public.vault_member_remove(v uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  r public.member_role;
begin
  perform public.family_admin(v, uid);
  select m.role into r from public.vault_members m
    where m.vault_id = v and m.user_id = member and m.deleted_at is null;
  if r is null then return; end if;  -- gone already
  if r = 'owner' or member = uid then raise exception 'forbidden'; end if;
  perform public.drop_member(v, member);
  perform public.family_audit(v, 'member.removed', member);
end $$;

-- Moving (FR-FAM-3) -------------------------------------------------------------------------------------

-- Moves items and renewals with all that belongs to them. Parents go first: guard_vault_scope checks
-- each row against the one it points to. Who gets reminders starts over, since the people change.
create or replace function public.move_rows(item_ids uuid[], renewal_ids uuid[], src uuid, dst uuid) returns void
language plpgsql set search_path = '' as $$
declare all_renewals uuid[];
begin
  select coalesce(array_agg(r.id), '{}') into all_renewals from public.renewals r
    where r.vault_id = src and (r.id = any(renewal_ids) or r.item_id = any(item_ids));
  update public.items set vault_id = dst where id = any(item_ids);
  update public.renewals set vault_id = dst, remind_user_ids = null where id = any(all_renewals);
  -- No file is stored on the server yet. Once files are in R2, uploaded ones need copying to the new key.
  update public.documents set vault_id = dst,
      file_key = case when upload_state = 'uploaded' then file_key
                      else replace(file_key, 'v/' || src || '/', 'v/' || dst || '/') end
    where vault_id = src and (item_id = any(item_ids) or renewal_id = any(all_renewals));
  update public.coverages set vault_id = dst, remind_user_ids = null where item_id = any(item_ids);
  update public.service_events set vault_id = dst where item_id = any(item_ids);
  update public.claims set vault_id = dst where item_id = any(item_ids);
  update public.claim_events e set vault_id = dst from public.claims c
    where c.id = e.claim_id and c.item_id = any(item_ids);
  insert into public.moved_rows as m (from_vault, table_name, row_id)
    select src, 'items', i from unnest(item_ids) i
    union all select src, 'renewals', r from unnest(renewal_ids) r
    on conflict (from_vault, table_name, row_id) do update set server_seq = excluded.server_seq;
exception when unique_violation then
  raise exception 'duplicate_file';  -- documents_dedupe: that vault already has this bill
end $$;

create or replace function public.item_move(item uuid, to_vault uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare src uuid;
begin
  perform public.family_caller();
  select i.vault_id into src from public.items i where i.id = item and i.deleted_at is null for update;
  if src is null or not coalesce(public.can_write(src), false) then raise exception 'not_found'; end if;
  if not coalesce(public.can_write(to_vault), false) then raise exception 'forbidden'; end if;
  if src = to_vault then return; end if;
  -- The limit counts everything in the vaults one person owns, so moving between those is free
  if (select owner_id from public.vaults where id = src) <> (select owner_id from public.vaults where id = to_vault)
     and not public.vault_item_room(to_vault) then
    raise exception 'plan_required';
  end if;
  perform public.move_rows(array[item], '{}', src, to_vault);
  perform public.family_audit(to_vault, 'item.moved', item, jsonb_build_object('from', src));
end $$;

-- A renewal on its own (no item), such as a PUC or a policy. One with an item moves with the item.
create or replace function public.renewal_move(renewal uuid, to_vault uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare src uuid; owner_item uuid;
begin
  perform public.family_caller();
  select r.vault_id, r.item_id into src, owner_item from public.renewals r
    where r.id = renewal and r.deleted_at is null for update;
  if src is null or not coalesce(public.can_write(src), false) then raise exception 'not_found'; end if;
  if not coalesce(public.can_write(to_vault), false) then raise exception 'forbidden'; end if;
  if owner_item is not null then raise exception 'has_item'; end if;
  if src = to_vault then return; end if;
  perform public.move_rows('{}', array[renewal], src, to_vault);
  perform public.family_audit(to_vault, 'renewal.moved', renewal, jsonb_build_object('from', src));
end $$;

-- Leave (FR-FAM-6): family things stay with the family. The owner hands the vault over first; an owner
-- with nobody left takes everything back to their own vault and the family vault closes.
create or replace function public.vault_leave(v uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  mine public.member_role;
  home uuid;
begin
  perform 1 from public.vaults x where x.id = v and x.kind = 'family' and x.deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  select m.role into mine from public.vault_members m
    where m.vault_id = v and m.user_id = uid and m.deleted_at is null;
  if mine is null then return; end if;  -- left already
  if mine = 'owner' then
    if exists (select 1 from public.vault_members m
               where m.vault_id = v and m.user_id <> uid and m.deleted_at is null) then
      raise exception 'owner_must_transfer';
    end if;
    select x.id into home from public.vaults x
      where x.owner_id = uid and x.kind = 'personal' and x.deleted_at is null;
    perform public.move_rows(
      array(select i.id from public.items i where i.vault_id = v and i.deleted_at is null),
      array(select r.id from public.renewals r where r.vault_id = v and r.item_id is null and r.deleted_at is null),
      v, home);
    update public.vaults x set deleted_at = now() where x.id = v;
    delete from public.vault_invites i where i.vault_id = v and i.used_at is null;
  end if;
  perform public.drop_member(v, uid);
  perform public.family_audit(v, 'member.left', uid);
end $$;

-- For account-delete (service role): the family keeps its vault. Hands it to the longest-standing
-- admin, else member, else viewer, then takes the person out.
create or replace function public.family_on_account_delete(uid uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v constant uuid := public.family_of(uid);
  heir uuid;
begin
  if v is null then return; end if;
  perform 1 from public.vaults x where x.id = v for update;
  if exists (select 1 from public.vaults x where x.id = v and x.owner_id = uid) then
    select m.user_id into heir from public.vault_members m
      where m.vault_id = v and m.user_id <> uid and m.deleted_at is null
      order by m.role, m.joined_at limit 1;  -- enum order: owner, admin, member, viewer
    if heir is not null then
      update public.vaults x set owner_id = heir where x.id = v;
      update public.vault_members m set role = 'owner', managed_by = null where m.vault_id = v and m.user_id = heir;
      insert into public.audit_log (vault_id, actor_id, action, target_type, target_id)
        values (v, uid, 'vault.handed_over', 'vault', heir);
    end if;
  end if;
  perform public.drop_member(v, uid);
end $$;

-- Sync --------------------------------------------------------------------------------------------------

-- Rows the caller has a copy of but can no longer see, because they moved to a vault the caller isn't in
create or replace function public.my_moved_rows(since bigint) returns table (table_name text, row_id uuid)
language sql stable security definer set search_path = '' as $$
  with mine as (select m.vault_id from public.vault_members m where m.user_id = auth.uid() and m.deleted_at is null)
  select x.table_name, x.row_id from public.moved_rows x
  where x.server_seq > since and x.from_vault in (select vault_id from mine)
    and coalesce((select i.vault_id from public.items i where x.table_name = 'items' and i.id = x.row_id),
                 (select r.vault_id from public.renewals r where x.table_name = 'renewals' and r.id = x.row_id))
        not in (select vault_id from mine)
$$;

-- As before, but created_by never comes from a device
create or replace function public.sync_columns(t text) returns text[]
language sql stable set search_path = '' as $$
  select case
    when t = 'profiles' then array['display_name', 'language', 'ui_mode', 'theme', 'time_zone',
                                   'quiet_start', 'quiet_end', 'reminder_defaults', 'updated_at']
    else (select array_agg(column_name::text order by ordinal_position)
          from information_schema.columns
          where table_schema = 'public' and table_name = t
            and column_name not in ('server_seq', 'updated_by', 'created_by'))
  end
$$;

-- As before, except: the item limit follows the vault's owner, and a row that moved to another vault
-- still takes edits and additions from a device that hasn't heard yet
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

-- As before, plus removed_rows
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
    'removed_rows', case when only_vault is null then coalesce(
        (select jsonb_agg(jsonb_build_object('table', m.table_name, 'id', m.row_id)) from public.my_moved_rows(since) m), '[]')
        else '[]' end,
    'server_time', now()
  ) into result;

  return result;
end $$;

-- Privileges: the first list is for signed-in users, the rest only for other functions ------------------

revoke all on function
  public.vault_create(text), public.vault_rename(uuid, text), public.vault_invite(uuid, public.member_role),
  public.vault_invite_role(uuid, public.member_role), public.vault_invite_cancel(uuid),
  public.vault_invite_preview(text), public.vault_join(text),
  public.vault_member_update(uuid, uuid, public.member_role, boolean, boolean),
  public.helped_settings(uuid, uuid, text, text), public.vault_member_remove(uuid, uuid),
  public.item_move(uuid, uuid), public.renewal_move(uuid, uuid), public.vault_leave(uuid),
  public.my_moved_rows(bigint) from public, anon;
grant execute on function
  public.vault_create(text), public.vault_rename(uuid, text), public.vault_invite(uuid, public.member_role),
  public.vault_invite_role(uuid, public.member_role), public.vault_invite_cancel(uuid),
  public.vault_invite_preview(text), public.vault_join(text),
  public.vault_member_update(uuid, uuid, public.member_role, boolean, boolean),
  public.helped_settings(uuid, uuid, text, text), public.vault_member_remove(uuid, uuid),
  public.item_move(uuid, uuid), public.renewal_move(uuid, uuid), public.vault_leave(uuid),
  public.my_moved_rows(bigint) to authenticated;
revoke all on function
  public.family_caller(), public.family_of(uuid), public.can_own_family(uuid), public.family_admin(uuid, uuid),
  public.family_audit(uuid, text, uuid, jsonb), public.invite_hash(text), public.drop_member(uuid, uuid),
  public.open_invite(text), public.move_rows(uuid[], uuid[], uuid, uuid),
  public.family_on_account_delete(uuid) from public, anon, authenticated;
grant execute on function public.family_on_account_delete(uuid), public.family_of(uuid),
  public.drop_member(uuid, uuid) to service_role;
