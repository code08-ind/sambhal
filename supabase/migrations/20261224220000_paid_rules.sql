-- What needs a paid plan from the day plans are sold (01_PRD.md section 6; the owner's decisions of
-- 24 December 2026). AI already does (20261223170000_ai_paid_only.sql).

-- Making a family vault needs the Family plan. Families that exist are not looked at again: they stay.
create or replace function public.can_own_family(uid uuid) returns boolean
language sql stable set search_path = '' as $$ select public.own_plan(uid) = 'family' $$;

-- The summary email and WhatsApp reminders. Choices made before are kept, and count again with a plan.
create or replace function public.messages_allowed(uid uuid) returns boolean
language sql stable set search_path = '' as $$ select public.current_plan(uid) <> 'free' $$;

-- As before, with a reason of its own: 'plan_required' is about how many things are backed up
create or replace function public.vault_create(name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  clean constant text := btrim(coalesce(name, ''));
  v uuid;
begin
  if char_length(clean) not between 1 and 60 then raise exception 'bad_name'; end if;
  if public.family_of(uid) is not null then raise exception 'already_in_family'; end if;
  if not public.can_own_family(uid) then raise exception 'family_plan'; end if;
  insert into public.vaults (kind, name, owner_id) values ('family', clean, uid) returning id into v;
  insert into public.vault_members (vault_id, user_id, role) values (v, uid, 'owner');
  perform public.family_audit(v, 'vault.created', v);
  return v;
end $$;

-- As before, but for who may be handed the vault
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
      -- A family whose owner pays goes to somebody who pays. One from before plans were sold, or whose
      -- plan has ended, can go to anybody.
      if public.can_own_family(uid) and not public.can_own_family(member) then
        raise exception 'family_plan_owner';
      end if;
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
