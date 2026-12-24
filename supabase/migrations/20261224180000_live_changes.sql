-- A change on one device shows on the others within seconds (03_API_DESIGN.md section 4.2).
-- After a change the server tells everyone who can see it "something changed", on a private Realtime
-- channel of their own ('user:<id>'). The message carries no data: the device then syncs as it always
-- does, so row-level security and the merge rules stay in one place. A message that is lost costs
-- nothing but time: devices still sync by themselves.

-- One message for each person and transaction, however many rows it changes.
create function public.tell_changed(people uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  told text := coalesce(current_setting('sambhal.told', true), '');
  p uuid;
begin
  foreach p in array coalesce(people, '{}') loop
    continue when p is null or position(p::text in told) > 0;
    told := told || p::text || ' ';
    perform realtime.send('{}'::jsonb, 'changed', 'user:' || p::text, true);
  end loop;
  perform set_config('sambhal.told', told, true);
exception when others then
  raise warning 'tell_changed: %', sqlerrm; -- never in the way of the change itself
end $$;
revoke all on function public.tell_changed(uuid[]) from public, anon, authenticated;

-- Rows of a vault: everyone in it; when a thing moves to another vault, those it leaves too.
create function public.tell_vault() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  vaults uuid[] := array[new.vault_id];
begin
  if tg_op = 'UPDATE' and old.vault_id is distinct from new.vault_id then
    vaults := vaults || old.vault_id;
  end if;
  perform public.tell_changed(array(
    select distinct m.user_id from public.vault_members m
    where m.vault_id = any(vaults) and m.deleted_at is null));
  return null;
end $$;

create function public.tell_vault_itself() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tell_changed(array(
    select m.user_id from public.vault_members m where m.vault_id = new.id and m.deleted_at is null));
  return null;
end $$;

-- Someone joined, left, was removed or got another role: the others, and the person
create function public.tell_members() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tell_changed(new.user_id || array(
    select m.user_id from public.vault_members m
    where m.vault_id = new.vault_id and m.deleted_at is null));
  return null;
end $$;

-- A name, mode, language, theme or reminder choice: the person's other devices, and their family
create function public.tell_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tell_changed(new.id || array(
    select distinct b.user_id
    from public.vault_members a
    join public.vault_members b on b.vault_id = a.vault_id and b.deleted_at is null
    where a.user_id = new.id and a.deleted_at is null));
  return null;
end $$;

-- A forwarded bill arrived, or the plan changed: only the person
create function public.tell_person() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.tell_changed(array[new.user_id]);
  return null;
end $$;

revoke all on function public.tell_vault(), public.tell_vault_itself(), public.tell_members(),
  public.tell_profile(), public.tell_person() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['items', 'documents', 'coverages', 'renewals', 'service_events', 'claims', 'claim_events']
  loop
    execute format('create trigger %1$s_tell after insert or update on public.%1$I
                    for each row execute function public.tell_vault()', t);
  end loop;
end $$;
create trigger vaults_tell after insert or update on public.vaults
  for each row execute function public.tell_vault_itself();
create trigger vault_members_tell after insert or update on public.vault_members
  for each row execute function public.tell_members();
create trigger profiles_tell after insert or update on public.profiles
  for each row execute function public.tell_profile();
create trigger forwarded_bills_tell after insert or update on public.forwarded_bills
  for each row execute function public.tell_person();
create trigger entitlements_tell after insert or update on public.entitlements
  for each row execute function public.tell_person();

-- Only one's own channel can be listened to, and nobody but the server can send on it
create policy own_changes on realtime.messages for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
