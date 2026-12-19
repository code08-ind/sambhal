-- From the security check of 19 December 2026 (docs/Project Notes.md).

-- 1. Sambhal has no passwords: people log in with an emailed code. A password set through the auth API
-- (at sign-up with somebody else's address, or with a stolen session) would be a second, silent way in.
create function public.no_passwords() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.encrypted_password := '';
  return new;
end $$;
revoke all on function public.no_passwords() from public, anon, authenticated;
create trigger no_passwords before insert or update on auth.users
  for each row when (coalesce(new.encrypted_password, '') <> '') execute function public.no_passwords();
update auth.users set encrypted_password = '' where coalesce(encrypted_password, '') <> '';

-- 2. Where a file is, and whether it has arrived, is the server's to say. Otherwise a row could point at
-- somebody else's file, to read it or to have the purge delete it. The key always has the row's own vault
-- and id (moving a thing to another vault renames it, as the server).
create function public.guard_file_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    new.file_key := format('v/%s/d/%s.%s', new.vault_id, new.id, case new.mime_type
      when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' else 'webp' end);
    new.upload_state := 'pending';
    new.thumb_key := null;
    new.ocr_text_key := null;
  else
    new.file_key := old.file_key;
    new.upload_state := old.upload_state;
    new.thumb_key := old.thumb_key;
    new.ocr_text_key := old.ocr_text_key;
    new.mime_type := old.mime_type;
    new.bytes := old.bytes;
    new.sha256 := old.sha256;
  end if;
  return new;
end $$;
create trigger documents_file_fields before insert or update on public.documents
  for each row execute function public.guard_file_fields();

create function public.guard_kit_file() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.kit_file_key := case when tg_op = 'UPDATE' then old.kit_file_key end;
  end if;
  return new;
end $$;
create trigger claims_kit_file before insert or update on public.claims
  for each row execute function public.guard_kit_file();

-- 3. Sizes: every text a client can write has an end. The app's fields stop at 200 letters.
alter table public.items
  add constraint items_text_sizes check (
    greatest(char_length(category), char_length(room), char_length(brand), char_length(model),
             char_length(serial_no), char_length(store_name), char_length(store_gstin), char_length(order_ref)) <= 200);
alter table public.coverages
  add constraint coverages_text_sizes check (
    greatest(char_length(part_name), char_length(provider), char_length(policy_no)) <= 200
    and coalesce(cardinality(reminder_offsets), 0) <= 50 and coalesce(cardinality(remind_user_ids), 0) <= 50);
alter table public.renewals
  add constraint renewals_text_sizes check (
    greatest(char_length(provider), char_length(reference_no)) <= 200
    and char_length(history::text) <= 60000
    and coalesce(cardinality(reminder_offsets), 0) <= 50 and coalesce(cardinality(remind_user_ids), 0) <= 50);
alter table public.claims add constraint claims_text_sizes check (char_length(ticket_no) <= 200);
alter table public.documents add constraint documents_extracted_size check (char_length(extracted::text) <= 30000);
alter table public.profiles
  add constraint profiles_text_sizes check (char_length(reminder_defaults::text) <= 10000 and char_length(time_zone) <= 64);
alter table public.consents add constraint consents_notice_size check (char_length(notice_version) <= 40);

-- 4. A stop for a runaway or hostile client, far above any real household
create function public.guard_vault_rows() returns trigger
language plpgsql set search_path = '' as $$
declare many boolean;
begin
  if current_user = 'authenticated' then
    execute format('select count(*) >= 10000 from (select 1 from public.%I where vault_id = $1 limit 10000) x', tg_table_name)
      using new.vault_id into many;
    if many then raise exception 'This vault is full' using errcode = '54000'; end if;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['items', 'documents', 'coverages', 'renewals', 'service_events', 'claims', 'claim_events'] loop
    execute format('create trigger %I before insert on public.%I for each row execute function public.guard_vault_rows()',
                   t || '_vault_rows', t);
  end loop;
end $$;

-- 5. Proof that the notice was shown and agreed to when the account was made (DPDP Act)
alter type public.consent_purpose add value if not exists 'account';
