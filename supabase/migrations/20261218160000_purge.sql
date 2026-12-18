-- cron-purge: erases deleted accounts and old data every night. 02_DB_DESIGN.md section 12.8.
-- The website's privacy policy promises these times (apps/web/src/legal.ts): change both together.
create extension if not exists pg_cron with schema pg_catalog;

-- What each run did: counts only. Nothing here for a day, or failed > 0, needs looking at.
create table public.purge_runs (
  id       bigint generated always as identity primary key,
  ran_at   timestamptz not null default now(),
  accounts int not null,
  failed   int not null,
  blanked  int not null
);
alter table public.purge_runs enable row level security;  -- server only

-- Keys of stored files whose document is gone. Empty until file storage (R2) exists; the job that
-- deletes the files then works through it.
create table public.files_to_delete (
  file_key   text primary key,
  created_at timestamptz not null default now()
);
alter table public.files_to_delete enable row level security;  -- server only

-- Everything of one person. What they shared stays with a family someone else owns.
create or replace function public.erase_account(uid uuid) returns void
language plpgsql set search_path = '' as $$
declare mine uuid[];
begin
  perform public.family_on_account_delete(uid);  -- done when they deleted the account; safe again
  select coalesce(array_agg(v.id), '{}') into mine from public.vaults v where v.owner_id = uid;

  insert into public.files_to_delete (file_key)
    select d.file_key from public.documents d where d.vault_id = any(mine) and d.upload_state = 'uploaded'
    union select d.thumb_key from public.documents d where d.vault_id = any(mine) and d.thumb_key is not null
    union select d.ocr_text_key from public.documents d where d.vault_id = any(mine) and d.ocr_text_key is not null
    union select c.kit_file_key from public.claims c where c.vault_id = any(mine) and c.kit_file_key is not null
    union select b.file_key from public.forwarded_bills b where b.user_id = uid and b.file_key is not null
    on conflict do nothing;

  -- Rows before the rows they point to
  delete from public.share_links s where s.vault_id = any(mine) or s.created_by = uid;
  delete from public.inbound_emails e where e.user_id = uid;
  delete from public.claim_events x where x.vault_id = any(mine);
  delete from public.claims x where x.vault_id = any(mine);
  delete from public.service_events x where x.vault_id = any(mine);
  delete from public.documents x where x.vault_id = any(mine);
  delete from public.coverages x where x.vault_id = any(mine);
  delete from public.renewals x where x.vault_id = any(mine);
  delete from public.items x where x.vault_id = any(mine);
  delete from public.inbound_addresses a where a.user_id = uid;
  update public.entitlements e set family_vault_id = null where e.family_vault_id = any(mine);
  delete from public.vaults v where v.id = any(mine);  -- with its members, invites and moved_rows

  delete from public.vault_invites i where i.created_by = uid;
  update public.vault_invites i set used_by = null where i.used_by = uid;
  delete from public.audit_log l where l.vault_id = any(mine);
  update public.audit_log l set actor_id = null where l.actor_id = uid;
  update public.audit_log l set target_id = null where l.target_id = uid;

  delete from auth.users u where u.id = uid;  -- with the profile and everything that hangs off it
end $$;

-- Blanks what was deleted over 30 days ago. The empty rows stay: a phone that was off for months
-- still has to hear that they are gone, and would otherwise bring them back. Blanking counts as a
-- change, so phones drop the old words too. Each `where` skips rows already blank.
create or replace function public.blank_deleted_rows(older_than timestamptz) returns int
language plpgsql set search_path = '' as $$
declare
  n int;
  total int := 0;
begin
  insert into public.files_to_delete (file_key)
    select d.file_key from public.documents d where d.deleted_at < older_than and d.upload_state = 'uploaded'
    union select d.thumb_key from public.documents d where d.deleted_at < older_than and d.thumb_key is not null
    union select d.ocr_text_key from public.documents d where d.deleted_at < older_than and d.ocr_text_key is not null
    union select c.kit_file_key from public.claims c where c.deleted_at < older_than and c.kit_file_key is not null
    on conflict do nothing;

  update public.items set name = '-', category = 'other', room = null, brand = null, model = null,
      serial_no = null, purchase_date = null, delivery_date = null, price_paise = null, store_name = null,
      store_gstin = null, order_ref = null, notes = null
    where deleted_at < older_than and name <> '-';
  get diagnostics n = row_count; total := total + n;

  update public.documents set file_key = '-', thumb_key = null, ocr_text_key = null, extracted = null,
      sha256 = repeat('0', 64), upload_state = 'pending'
    where deleted_at < older_than and file_key <> '-';
  get diagnostics n = row_count; total := total + n;

  update public.coverages set part_name = case when kind = 'part_warranty' then '-' end, provider = null,
      policy_no = null, terms_text = null, remind_user_ids = null
    where deleted_at < older_than and (provider is not null or policy_no is not null or terms_text is not null
      or remind_user_ids is not null or coalesce(part_name, '-') <> '-');
  get diagnostics n = row_count; total := total + n;

  update public.renewals set title = '-', amount_paise = null, provider = null, reference_no = null,
      notes = null, history = '[]', remind_user_ids = null
    where deleted_at < older_than and title <> '-';
  get diagnostics n = row_count; total := total + n;

  update public.service_events set summary = '-', cost_paise = null
    where deleted_at < older_than and summary <> '-';
  get diagnostics n = row_count; total := total + n;

  update public.claims set fault_text = null, ticket_no = null, kit_file_key = null
    where deleted_at < older_than and (fault_text is not null or ticket_no is not null or kit_file_key is not null);
  get diagnostics n = row_count; total := total + n;

  update public.claim_events set note = null where deleted_at < older_than and note is not null;
  get diagnostics n = row_count; total := total + n;
  return total;
end $$;

create or replace function public.purge() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid;
  done int := 0;
  failed int := 0;
begin
  -- A day early: "within 30 days" holds whatever the hour, and sign-in is still blocked (account-delete)
  for uid in select p.id from public.profiles p where p.deleted_at < now() - interval '29 days' loop
    begin
      perform public.erase_account(uid);
      done := done + 1;
    exception when others then  -- one problem account must not stop the rest; tried again tomorrow
      failed := failed + 1;
      raise warning 'purge: an account could not be erased (%)', sqlstate;
    end;
  end loop;

  delete from public.inbound_emails where received_at < now() - interval '30 days';
  delete from public.whatsapp_messages where received_at < now() - interval '30 days';
  delete from public.whatsapp_link_codes where expires_at < now();
  -- Bills dealt with; and ones never reviewed, whose files are gone by then
  insert into public.files_to_delete (file_key)
    select b.file_key from public.forwarded_bills b where b.file_key is not null
      and b.received_at < now() - case when b.state = 'new' then interval '90 days' else interval '30 days' end
    on conflict do nothing;
  delete from public.forwarded_bills b
    where b.received_at < now() - case when b.state = 'new' then interval '90 days' else interval '30 days' end;
  delete from public.vault_invites where expires_at < now() - interval '30 days';
  delete from public.reminders where fire_at < now() - interval '30 days';
  delete from public.audit_log where created_at < now() - interval '1 year';
  delete from public.purge_runs where ran_at < now() - interval '1 year';

  insert into public.purge_runs (accounts, failed, blanked)
    values (done, failed, public.blank_deleted_rows(now() - interval '30 days'));
end $$;

revoke all on function public.erase_account(uuid), public.blank_deleted_rows(timestamptz), public.purge()
  from public, anon, authenticated;

-- 22:00 UTC is 03:30 in India
select cron.schedule('purge', '0 22 * * *', 'select public.purge()');
