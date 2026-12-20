-- File backup (03_API_DESIGN.md section 5). The phone puts each bill straight into R2 with a signed
-- address; these functions decide who may, keep count of the storage, and say what can be deleted.
-- A file keeps its key when its thing moves to another vault: who may open it follows from the
-- document's row, never from the key.

-- Uploads that were allowed and haven't been confirmed. They count towards the storage, and an
-- abandoned one leads the clean-up to a file nobody else knows about.
create table public.file_uploads (
  document_id uuid primary key,
  file_key    text not null,
  owner_id    uuid not null,
  bytes       integer not null,
  started_at  timestamptz not null default now()
);
create index file_uploads_owner on public.file_uploads(owner_id);
alter table public.file_uploads enable row level security;  -- server only

-- storage.bytes in 01_PRD.md section 6
create function public.storage_limit(p public.plan_code) returns bigint
language sql immutable set search_path = '' as $$
  select case p when 'family' then 20 when 'plus' then 5 else 1 end * 1073741824::bigint
$$;

-- What one person's vaults hold. `live` is what they see; `kept` adds deleted bills, whose files stay
-- for 30 days.
create function public.storage_held(uid uuid, out live bigint, out kept bigint)
language sql stable set search_path = '' as $$
  with docs as (
    select d.bytes, d.deleted_at from public.documents d join public.vaults v on v.id = d.vault_id
    where v.owner_id = uid and d.upload_state = 'uploaded'
  ), started as (
    select coalesce(sum(u.bytes), 0) as bytes from public.file_uploads u
    where u.owner_id = uid and u.started_at > now() - interval '1 hour'
  )
  select coalesce(sum(docs.bytes) filter (where docs.deleted_at is null), 0)::bigint + (select bytes from started),
         coalesce(sum(docs.bytes), 0)::bigint + (select bytes from started)
  from docs
$$;

-- For Settings > Backup
create function public.storage_usage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('used', h.live, 'limit', public.storage_limit(public.current_plan(auth.uid())))
  from public.storage_held(auth.uid()) h
$$;

-- May the caller upload this document's file? { outcome: 'ok', file_key, mime_type, bytes, sha256 }, or
-- 'uploaded' (nothing to do), 'not_found', 'storage_full', 'wait' (the old file is still being deleted).
-- Size, type and fingerprint come from the row, where they can't be changed (guard_file_fields).
create function public.file_upload_start(doc uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents;
  owner uuid;
  lim bigint;
  held record;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into d from public.documents x where x.id = doc and x.deleted_at is null;
  if d.id is null or not coalesce(public.can_write(d.vault_id), false) then
    return jsonb_build_object('outcome', 'not_found');
  end if;
  if d.upload_state = 'uploaded' then return jsonb_build_object('outcome', 'uploaded'); end if;
  if exists (select 1 from public.files_to_delete f where f.file_key = d.file_key) then
    return jsonb_build_object('outcome', 'wait');
  end if;

  -- The vault's owner pays for the space, whoever adds the bill. One at a time per owner, so two
  -- phones can't both take the last of it.
  select v.owner_id into owner from public.vaults v where v.id = d.vault_id;
  perform pg_advisory_xact_lock(hashtextextended('storage:' || owner, 0));
  lim := public.storage_limit(public.current_plan(owner));
  -- Asked again for the same file: the first time no longer counts
  with gone as (delete from public.file_uploads u where u.document_id = doc returning u.file_key)
    insert into public.files_to_delete (file_key) select g.file_key from gone g where g.file_key <> d.file_key
    on conflict do nothing;
  select * into held from public.storage_held(owner);
  -- Deleted bills don't count, but filling and deleting over and over has an end too
  if held.live + d.bytes > lim or held.kept + d.bytes > 2 * lim then
    return jsonb_build_object('outcome', 'storage_full', 'used', held.live, 'limit', lim, 'mine', owner = auth.uid());
  end if;
  insert into public.file_uploads (document_id, file_key, owner_id, bytes) values (doc, d.file_key, owner, d.bytes);
  return jsonb_build_object('outcome', 'ok', 'file_key', d.file_key, 'mime_type', d.mime_type,
                            'bytes', d.bytes, 'sha256', d.sha256);
end $$;

-- The file has arrived (files-complete looked). False when the document was deleted or moved meanwhile;
-- the clean-up then finds the file through file_uploads.
create function public.file_upload_done(doc uuid, key text) returns boolean
language plpgsql security invoker set search_path = '' as $$
begin
  update public.documents d set upload_state = 'uploaded'
    where d.id = doc and d.file_key = key and d.deleted_at is null and d.upload_state <> 'uploaded';
  if not found and not exists (select 1 from public.documents d
      where d.id = doc and d.file_key = key and d.deleted_at is null) then
    return false;
  end if;
  delete from public.file_uploads u where u.document_id = doc and u.file_key = key;
  return true;
end $$;

-- For cron-files: the next files to delete. Uploads given up a day ago join the list first. A key a
-- living document uses is never on it.
create function public.files_to_remove(most int default 500) returns setof text
language plpgsql security invoker set search_path = '' as $$
begin
  with stale as (
    delete from public.file_uploads u where u.started_at < now() - interval '1 day' returning u.file_key
  ) insert into public.files_to_delete (file_key) select s.file_key from stale s on conflict do nothing;
  delete from public.files_to_delete f
    where exists (select 1 from public.documents d
                  where d.file_key = f.file_key and d.upload_state = 'uploaded' and d.deleted_at is null);
  return query select f.file_key from public.files_to_delete f order by f.created_at limit most;
end $$;

create function public.files_removed(keys text[]) returns void
language sql security invoker set search_path = '' as $$
  delete from public.files_to_delete f where f.file_key = any(keys)
$$;

-- The clean-up looks documents up by key
create index documents_file_key on public.documents(file_key) where upload_state = 'uploaded';

revoke all on function public.storage_limit(public.plan_code), public.storage_held(uuid), public.storage_usage(),
  public.file_upload_start(uuid), public.file_upload_done(uuid, text), public.files_to_remove(int),
  public.files_removed(text[]) from public, anon, authenticated;
grant execute on function public.storage_usage(), public.file_upload_start(uuid) to authenticated;
grant execute on function public.file_upload_done(uuid, text), public.files_to_remove(int),
  public.files_removed(text[]) to service_role;
revoke all on public.file_uploads from anon, authenticated;
grant select, insert, update, delete on public.file_uploads, public.files_to_delete to service_role;
grant select, update on public.documents to service_role;

select cron.schedule('files', '20 * * * *', $$select public.call_cron('cron-files')$$);
