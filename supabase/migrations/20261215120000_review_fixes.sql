-- Fixes from the Phase 2 review (docs/Progress.md). The app writes through sync_push, but a
-- signed-in user can also reach the tables directly, so these rules belong to the tables.

-- 1. Profiles: only the columns sync_push lets a device change (not email, deleted_at or seq columns)
revoke update on public.profiles from authenticated;
grant update (display_name, language, ui_mode, theme, time_zone, quiet_start, quiet_end,
              reminder_defaults, updated_at) on public.profiles to authenticated;

-- 2. The free plan's item limit, however the item is written. sync_push checks first and answers
-- plan_required; this stops inserts (and undeletes) that don't go through it.
create or replace function public.vault_item_room(v uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select l.lim is null or (
      select count(*) from public.items i join public.vaults o on o.id = i.vault_id
      where o.owner_id = w.owner_id and i.deleted_at is null) < l.lim
    from public.vaults w,
      lateral (select public.item_cloud_limit(public.current_plan(w.owner_id)) lim) l
    where w.id = v and public.can_read(v)), true)  -- not a member: row-level security refuses it anyway
$$;
revoke all on function public.vault_item_room(uuid) from public, anon;
grant execute on function public.vault_item_room(uuid) to authenticated;

create or replace function public.guard_item_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.deleted_at is null
     and (tg_op = 'INSERT' or old.deleted_at is not null)
     and not public.vault_item_room(new.vault_id) then
    raise exception 'The free plan''s item limit is reached' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger items_limit before insert or update of deleted_at on public.items
  for each row execute function public.guard_item_limit();
