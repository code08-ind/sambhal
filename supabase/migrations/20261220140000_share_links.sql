-- Share one thing by link (FR-SHR-3; 03_API_DESIGN.md section 7.2). Anyone with the link sees a page
-- about the thing, without an account, until it is stopped or its time runs out. The link itself is
-- never stored, only its hash, so nobody can read links out of the database.
alter table public.share_links
  drop column hide_personal,
  add column show_price   boolean not null default false,
  add column show_service boolean not null default true,
  add column show_serial  boolean not null default false,
  add column opened       integer not null default 0,
  add constraint share_links_time check (expires_at <= created_at + interval '31 days');
create index share_links_item on public.share_links(item_id);
create index share_links_maker on public.share_links(created_by, created_at);

-- A link follows its thing to another vault
create function public.share_links_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.share_links s set vault_id = new.vault_id where s.item_id = new.id;
  return null;
end $$;
create trigger items_share_links after update of vault_id on public.items
  for each row when (old.vault_id is distinct from new.vault_id) execute function public.share_links_follow();

-- Letters and digits that can't be mistaken for each other: 12 of 57 is about 70 bits
create function public.share_token() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letters constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  token text := '';
  b int;
begin
  while char_length(token) < 12 loop
    b := get_byte(extensions.gen_random_bytes(1), 0);
    if b < 228 then token := token || substr(letters, b % 57 + 1, 1); end if;  -- 4 x 57: no letter is likelier
  end loop;
  return token;
end $$;

create function public.share_token_hash(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(token, 'sha256'), 'hex')
$$;

-- Does it still work? It ends with its time, when stopped, with the thing, and with its maker's place
-- in the vault: someone who left the family no longer shows its things around.
create function public.share_link_works(l public.share_links) returns boolean
language sql stable set search_path = '' as $$
  select l.revoked_at is null and l.expires_at > now()
    and exists (select 1 from public.items i where i.id = l.item_id and i.deleted_at is null)
    and exists (select 1 from public.vaults v where v.id = l.vault_id and v.deleted_at is null)
    and exists (select 1 from public.vault_members m join public.profiles p on p.id = m.user_id
                where m.vault_id = l.vault_id and m.user_id = l.created_by and m.deleted_at is null
                  and m.role in ('owner', 'admin', 'member') and p.deleted_at is null)
$$;

create function public.share_link_create(
  item uuid, days int default 7, price boolean default false, service boolean default true,
  serial boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid constant uuid := public.family_caller();
  v uuid;
  token constant text := public.share_token();
  made public.share_links;
begin
  select i.vault_id into v from public.items i where i.id = item and i.deleted_at is null;
  if v is null or public.vault_role(v) is null then raise exception 'not_found'; end if;
  if not public.can_write(v) then raise exception 'forbidden'; end if;
  if days is null or days not in (1, 7, 30) then raise exception 'invalid'; end if;
  if (select count(*) from public.share_links s
      where s.created_by = uid and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many';
  end if;
  insert into public.share_links (vault_id, item_id, token_hash, expires_at, created_by,
                                  show_price, show_service, show_serial)
    values (v, item, public.share_token_hash(token), now() + make_interval(days => days), uid,
            coalesce(price, false), coalesce(service, true), coalesce(serial, false))
    returning * into made;
  perform public.family_audit(v, 'item.shared', item);
  return jsonb_build_object('id', made.id, 'token', token, 'expires_at', made.expires_at);
end $$;

-- Its maker, or anyone who may change the thing
create function public.share_link_stop(link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid constant uuid := public.family_caller();
begin
  update public.share_links s set revoked_at = now()
    where s.id = link and s.revoked_at is null and (s.created_by = uid or public.can_write(s.vault_id));
end $$;

-- Links to things the caller may change, newest first; ended ones for 30 days
create function public.share_links_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'item_id', s.item_id, 'name', i.name, 'category', i.category, 'opened', s.opened,
      'works', public.share_link_works(s), 'mine', s.created_by = auth.uid(),
      'ends_at', least(s.expires_at, coalesce(s.revoked_at, s.expires_at)))
      order by public.share_link_works(s) desc, s.created_at desc), '[]')
  from public.share_links s join public.items i on i.id = s.item_id and i.deleted_at is null
  where auth.uid() is not null and public.can_write(s.vault_id)
$$;

-- The page's contents, for anyone with the link. Null when it doesn't work, whatever the reason.
-- Only what the maker chose, and never who they are, notes, insurance or what a repair cost.
create function public.shared_item(token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  l public.share_links;
  i public.items;
begin
  if token is null or token !~ '^[2-9A-HJ-NP-Za-km-z]{12}$' then return null; end if;
  select * into l from public.share_links s where s.token_hash = public.share_token_hash(token);
  if l.id is null or not public.share_link_works(l) then return null; end if;
  update public.share_links s set opened = s.opened + 1 where s.id = l.id and s.opened < 1000000;
  select * into i from public.items x where x.id = l.item_id;
  return jsonb_build_object(
    'name', i.name, 'category', i.category, 'model', i.model, 'store_name', i.store_name,
    'purchase_date', i.purchase_date, 'expires_at', l.expires_at,
    'price_paise', case when l.show_price then i.price_paise end,
    'serial_no', case when l.show_serial then i.serial_no end,
    'coverages', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'part_name', c.part_name,
        'starts_on', c.starts_on, 'ends_on', c.ends_on) order by c.ends_on desc)
      from public.coverages c where c.item_id = i.id and c.deleted_at is null
        and c.kind in ('warranty', 'extended_warranty', 'part_warranty', 'amc')), '[]'),
    'services', case when l.show_service then coalesce((select jsonb_agg(jsonb_build_object(
        'happened_on', e.happened_on, 'summary', e.summary, 'provider', e.provider,
        'under_warranty', e.under_warranty) order by e.happened_on desc)
      from public.service_events e where e.item_id = i.id and e.deleted_at is null), '[]') else '[]' end);
end $$;

revoke all on function public.share_links_follow(), public.share_token(), public.share_token_hash(text),
  public.share_link_works(public.share_links), public.share_link_create(uuid, int, boolean, boolean, boolean),
  public.share_link_stop(uuid), public.share_links_list(), public.shared_item(text) from public, anon, authenticated;
grant execute on function public.share_link_create(uuid, int, boolean, boolean, boolean),
  public.share_link_stop(uuid), public.share_links_list() to authenticated;
grant execute on function public.shared_item(text) to anon, authenticated;

select cron.schedule('share-links', '30 22 * * *',
  $$delete from public.share_links where least(expires_at, coalesce(revoked_at, expires_at)) < now() - interval '30 days'$$);
