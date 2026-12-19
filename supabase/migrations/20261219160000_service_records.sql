-- Service history (FR-ITEM-6) as designed: who did the work, a note, and whether the warranty paid.
alter table public.service_events
  add column provider text check (char_length(provider) <= 120),
  add column note text check (char_length(note) <= 2000),
  add column under_warranty boolean not null default false;

-- As before, plus the new columns: nothing written in a deleted record may stay (02_DB_DESIGN.md 12.8)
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

  update public.service_events set summary = '-', cost_paise = null, provider = null, note = null
    where deleted_at < older_than and summary <> '-';
  get diagnostics n = row_count; total := total + n;

  update public.claims set fault_text = null, ticket_no = null, kit_file_key = null
    where deleted_at < older_than and (fault_text is not null or ticket_no is not null or kit_file_key is not null);
  get diagnostics n = row_count; total := total + n;

  update public.claim_events set note = null where deleted_at < older_than and note is not null;
  get diagnostics n = row_count; total := total + n;
  return total;
end $$;
