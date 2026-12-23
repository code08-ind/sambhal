-- "Call Amit" in Simple Mode Help (FR-FAM-5): the number a helper chooses to show the person they help.
-- Not on vault_members, which every member's phone gets a copy of: only the two people may read it.
create table public.helper_phones (
  vault_id   uuid not null,
  member_id  uuid not null,  -- who is helped
  helper_id  uuid not null references public.profiles(id) on delete cascade,
  phone      text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  updated_at timestamptz not null default now(),
  primary key (vault_id, member_id),
  foreign key (vault_id, member_id) references public.vault_members(vault_id, user_id) on delete cascade
);
create index helper_phones_helper on public.helper_phones(helper_id);
alter table public.helper_phones enable row level security;
revoke all on public.helper_phones from anon, authenticated;
grant select on public.helper_phones to authenticated;
create policy helper_phones_read on public.helper_phones for select to authenticated
  using ((select auth.uid()) in (member_id, helper_id));

-- The helper adds, changes or (null) removes their number. Only for someone they help now.
create function public.helper_phone_set(v uuid, member uuid, number text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid constant uuid := public.family_caller();
begin
  -- Removing always works; the row is the caller's own
  if number is null then
    delete from public.helper_phones h where h.vault_id = v and h.member_id = member and h.helper_id = uid;
    return;
  end if;
  if number !~ '^\+91[6-9][0-9]{9}$' then raise exception 'bad_phone'; end if;
  -- Locked, so that help ending at the same moment can't leave a number behind
  perform 1 from public.vault_members m
    where m.vault_id = v and m.user_id = member and m.managed_by = uid and m.deleted_at is null for update;
  if not found then raise exception 'forbidden'; end if;
  insert into public.helper_phones (vault_id, member_id, helper_id, phone) values (v, member, uid, number)
    on conflict (vault_id, member_id) do update
      set helper_id = excluded.helper_id, phone = excluded.phone, updated_at = now();
end $$;
revoke all on function public.helper_phone_set(uuid, uuid, text) from public, anon;
grant execute on function public.helper_phone_set(uuid, uuid, text) to authenticated;

-- However the help ends (switched off, another helper, a role change, leaving), the number goes with it
create function public.drop_helper_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.helper_phones h
    where h.vault_id = new.vault_id and h.member_id = new.user_id
      and (new.deleted_at is not null or h.helper_id is distinct from new.managed_by);
  return null;
end $$;
revoke all on function public.drop_helper_phone() from public, anon, authenticated;
create trigger vault_members_helper_phone after update of managed_by, deleted_at on public.vault_members
  for each row execute function public.drop_helper_phone();
