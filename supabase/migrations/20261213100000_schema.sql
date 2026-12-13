-- Sambhal schema: docs/02_DB_DESIGN.md section 4.
-- Differences from the doc are marked "Not in the doc" and listed in the doc's section 12.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create sequence public.sync_seq;

-- 4.1 Enums ------------------------------------------------------------------

create type public.vault_kind       as enum ('personal', 'family');
create type public.member_role      as enum ('owner', 'admin', 'member', 'viewer');
create type public.item_status      as enum ('active', 'sold', 'given_away', 'disposed');
create type public.document_kind    as enum ('invoice', 'warranty_card', 'manual', 'photo', 'policy', 'certificate', 'other');
create type public.coverage_kind    as enum ('warranty', 'extended_warranty', 'part_warranty', 'return_window', 'amc', 'insurance');
create type public.renewal_kind     as enum ('puc', 'vehicle_insurance', 'health_insurance', 'servicing', 'amc', 'subscription', 'id_document', 'other');
create type public.claim_status     as enum ('open', 'technician_visited', 'resolved', 'rejected', 'cancelled');
create type public.reminder_channel as enum ('push', 'email', 'whatsapp');
create type public.reminder_state   as enum ('scheduled', 'sent', 'skipped', 'failed');
create type public.consent_purpose  as enum ('ai_processing', 'email_ingest', 'analytics', 'marketing');
create type public.plan_code        as enum ('free', 'plus', 'family');
create type public.job_state        as enum ('queued', 'running', 'done', 'failed');
create type public.capture_source   as enum ('scan', 'upload', 'share', 'email', 'manual', 'voice', 'web');

-- Stamps server_seq on every write. updated_at keeps the device's edit time
-- (used for conflict resolution) but can never be in the future.
create or replace function public.touch_row() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := least(coalesce(new.updated_at, now()), now());
  new.server_seq := nextval('public.sync_seq');
  new.updated_by := auth.uid();
  return new;
end $$;

-- 4.2 Profiles, vaults and membership ------------------------------------------

create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  display_name   text not null check (char_length(display_name) between 1 and 80),
  email          text,
  language       text not null default 'en' check (language in ('en', 'hi')),
  ui_mode        text not null default 'standard' check (ui_mode in ('standard', 'simple')),
  theme          text not null default 'system' check (theme in ('system', 'light', 'dark', 'high_contrast')),
  time_zone      text not null default 'Asia/Kolkata',
  quiet_start    time not null default '21:00',
  quiet_end      time not null default '08:00',
  reminder_defaults jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  server_seq     bigint not null default nextval('public.sync_seq'),
  updated_by     uuid
);
create index profiles_seq on public.profiles(server_seq); -- Not in the doc: for sync-pull

create table public.vaults (
  id          uuid primary key default gen_random_uuid(),
  kind        public.vault_kind not null,
  name        text not null check (char_length(name) between 1 and 60),
  owner_id    uuid not null references public.profiles(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  server_seq  bigint not null default nextval('public.sync_seq'),
  updated_by  uuid
);
-- One personal vault per user.
create unique index vaults_one_personal on public.vaults(owner_id) where kind = 'personal' and deleted_at is null;

create table public.vault_members (
  vault_id        uuid not null references public.vaults(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            public.member_role not null,
  gets_reminders  boolean not null default true,
  managed_by      uuid references public.profiles(id),   -- admin helping a Simple Mode member
  joined_at       timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid,
  primary key (vault_id, user_id)
);
create index vault_members_user on public.vault_members(user_id) where deleted_at is null;
create index vault_members_vault_seq on public.vault_members(vault_id, server_seq); -- Not in the doc: for sync-pull

create table public.vault_invites (
  id          uuid primary key default gen_random_uuid(),
  vault_id    uuid not null references public.vaults(id) on delete cascade,
  token_hash  text not null unique,          -- sha256 of the invite token; the token is never stored
  role        public.member_role not null default 'member' check (role <> 'owner'),
  created_by  uuid not null references public.profiles(id),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references public.profiles(id),
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- 4.3 Items, documents and coverages --------------------------------------------

create table public.items (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  name            text not null check (char_length(name) between 1 and 120),
  category        text not null default 'other',      -- appliance, electronics, vehicle, furniture, gadget, other
  room            text,
  brand           text,
  model           text,
  serial_no       text,
  purchase_date   date,
  delivery_date   date,
  price_paise     bigint check (price_paise >= 0),
  currency        char(3) not null default 'INR',
  store_name      text,
  store_gstin     text,
  order_ref       text,
  status          public.item_status not null default 'active',
  status_changed_at timestamptz,
  cover_document_id uuid,                              -- photo shown on cards
  source          public.capture_source not null default 'manual',
  notes           text check (char_length(notes) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid
);
create index items_vault_seq  on public.items(vault_id, server_seq);
create index items_vault_live on public.items(vault_id) where deleted_at is null;
create index items_name_trgm  on public.items using gin ((coalesce(name,'') || ' ' || coalesce(brand,'') || ' ' || coalesce(store_name,'')) extensions.gin_trgm_ops);

create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid references public.items(id),
  renewal_id      uuid,                                -- FK added after renewals
  kind            public.document_kind not null default 'invoice',
  file_key        text not null,                       -- R2 object key
  thumb_key       text,
  mime_type       text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  bytes           integer not null check (bytes > 0 and bytes <= 20 * 1024 * 1024),
  pages           smallint not null default 1,
  sha256          char(64) not null,
  upload_state    text not null default 'pending' check (upload_state in ('pending', 'uploaded', 'failed')),
  ocr_text_key    text,                                -- raw text in R2, not in Postgres
  extracted       jsonb,                               -- trimmed, confirmed fields only (under 4 KB)
  extracted_by    text check (extracted_by in ('device', 'ai', 'user')),
  source          public.capture_source not null,
  e2e_encrypted   boolean not null default false,      -- v2: client-side encrypted
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid,
  check (item_id is not null or renewal_id is not null or kind = 'other')
);
create index documents_vault_seq on public.documents(vault_id, server_seq);
create index documents_item      on public.documents(item_id) where deleted_at is null;
-- One copy of a file per vault: the app shows "Duplicate warning - Same file" (no "Save anyway").
-- A softer match (same store, date and amount, different file) only warns and can be saved anyway.
create unique index documents_dedupe on public.documents(vault_id, sha256) where deleted_at is null;

create table public.coverages (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid not null references public.items(id),
  kind            public.coverage_kind not null,
  part_name       text,                                -- for part_warranty: "Compressor"
  provider        text,                                -- brand, retailer, insurer
  policy_no       text,
  starts_on       date not null,
  ends_on         date not null,
  terms_text      text check (char_length(terms_text) <= 8000),
  reminder_offsets smallint[],                         -- days before ends_on; null = use defaults
  remind_user_ids uuid[],                              -- null = all members with gets_reminders
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid,
  check (ends_on >= starts_on),
  check (kind <> 'part_warranty' or part_name is not null)
);
create index coverages_vault_seq on public.coverages(vault_id, server_seq);
create index coverages_ends_on   on public.coverages(ends_on) where deleted_at is null;
create index coverages_item      on public.coverages(item_id) where deleted_at is null;

-- Coverage status is computed, not stored, so it never goes stale.
create or replace function public.coverage_status(ends_on date, today date default current_date)
returns text language sql immutable set search_path = '' as $$
  select case
    when ends_on < today then 'expired'
    when ends_on <= today + 30 then 'expiring'
    else 'covered' end
$$;

-- 4.4 Renewals, service history and claims --------------------------------------

create table public.renewals (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid references public.items(id),    -- optional link, e.g. car insurance to the car
  kind            public.renewal_kind not null,
  title           text not null check (char_length(title) between 1 and 120),
  due_on          date not null,
  repeat_unit     text check (repeat_unit in ('day', 'month', 'year')),
  repeat_every    smallint check (repeat_every between 1 and 120),
  amount_paise    bigint check (amount_paise >= 0),
  provider        text,
  reference_no    text,
  last_done_on    date,
  reminder_offsets smallint[],
  remind_user_ids uuid[],
  notes           text check (char_length(notes) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid,
  check ((repeat_unit is null) = (repeat_every is null))
);
create index renewals_vault_seq on public.renewals(vault_id, server_seq);
create index renewals_due_on    on public.renewals(due_on) where deleted_at is null;

alter table public.documents
  add constraint documents_renewal_fk foreign key (renewal_id) references public.renewals(id);

create table public.service_events (
  id            uuid primary key default gen_random_uuid(),
  vault_id      uuid not null references public.vaults(id),
  item_id       uuid not null references public.items(id),
  happened_on   date not null,
  summary       text not null check (char_length(summary) between 1 and 200),
  cost_paise    bigint check (cost_paise >= 0),
  document_id   uuid references public.documents(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  server_seq    bigint not null default nextval('public.sync_seq'),
  updated_by    uuid
);
create index service_events_vault_seq on public.service_events(vault_id, server_seq);

create table public.claims (
  id            uuid primary key default gen_random_uuid(),
  vault_id      uuid not null references public.vaults(id),
  item_id       uuid not null references public.items(id),
  coverage_id   uuid references public.coverages(id),
  status        public.claim_status not null default 'open',
  fault_text    text check (char_length(fault_text) <= 2000),
  ticket_no     text,
  kit_file_key  text,                                  -- generated claim kit PDF in R2
  opened_on     date not null default current_date,
  closed_on     date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  server_seq    bigint not null default nextval('public.sync_seq'),
  updated_by    uuid
);
create index claims_vault_seq on public.claims(vault_id, server_seq);

create table public.claim_events (
  id          uuid primary key default gen_random_uuid(),
  vault_id    uuid not null references public.vaults(id),
  claim_id    uuid not null references public.claims(id),
  status      public.claim_status not null,
  channel     text check (channel in ('call', 'whatsapp', 'email', 'pdf', 'in_person')),
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  server_seq  bigint not null default nextval('public.sync_seq'),
  updated_by  uuid
);
create index claim_events_vault_seq on public.claim_events(vault_id, server_seq);

-- 4.5 Reminders and devices -------------------------------------------------------

create table public.reminders (
  id            uuid primary key default gen_random_uuid(),
  vault_id      uuid not null references public.vaults(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  coverage_id   uuid references public.coverages(id) on delete cascade,
  renewal_id    uuid references public.renewals(id) on delete cascade,
  fire_at       timestamptz not null,
  channel       public.reminder_channel not null default 'push',
  state         public.reminder_state not null default 'scheduled',
  attempts      smallint not null default 0,
  sent_at       timestamptz,
  created_at    timestamptz not null default now(),
  check ((coverage_id is null) <> (renewal_id is null))
);
create index reminders_due on public.reminders(fire_at) where state = 'scheduled';
create unique index reminders_unique on public.reminders(user_id, coalesce(coverage_id, renewal_id), fire_at, channel);

create table public.devices (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  platform      text not null check (platform in ('android', 'ios', 'web')),
  push_token    text unique,
  app_version   text,
  locale        text,
  last_seen_at  timestamptz not null default now(),
  last_pull_seq bigint not null default 0,
  created_at    timestamptz not null default now()
);
create index devices_user on public.devices(user_id);

-- 4.6 Email ingestion and AI jobs (server only) -------------------------------------

create table public.inbound_addresses (
  user_id      uuid primary key references public.profiles(id) on delete cascade,
  local_part   text not null unique check (local_part ~ '^[a-z0-9][a-z0-9.\-]{3,40}$'),
  target_vault uuid not null references public.vaults(id),
  allowed_from text[] not null default '{}',            -- verified sender addresses of the user
  enabled      boolean not null default true,
  created_at   timestamptz not null default now()
);

create table public.inbound_emails (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  message_id     text not null,
  from_addr      text not null,
  subject        text,
  received_at    timestamptz not null,
  raw_key        text,                                 -- raw .eml in R2, deleted after 30 days
  state          text not null default 'received' check (state in ('received', 'rejected', 'parsed', 'draft_created', 'failed')),
  reject_reason  text,
  draft_item_id  uuid references public.items(id),
  created_at     timestamptz not null default now(),
  unique (user_id, message_id)
);

create table public.ai_jobs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  document_id   uuid references public.documents(id) on delete set null,
  kind          text not null check (kind in ('extract', 'qa', 'complaint_draft')),
  model         text not null,
  state         public.job_state not null default 'queued',
  input_tokens  integer,
  output_tokens integer,
  cost_micro_usd integer,
  error         text,
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index ai_jobs_user_month on public.ai_jobs(user_id, created_at);

-- 4.7 Consent, entitlements, usage and audit -----------------------------------------

create table public.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  purpose      public.consent_purpose not null,
  granted      boolean not null,
  notice_version text not null,                        -- which privacy notice the user saw
  created_at   timestamptz not null default now()      -- append-only history
);
create index consents_latest on public.consents(user_id, purpose, created_at desc);

create table public.entitlements (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  plan           public.plan_code not null default 'free',
  period         text check (period in ('month', 'year')),
  source         text not null default 'revenuecat',
  rc_app_user_id text,
  expires_at     timestamptz,
  family_vault_id uuid references public.vaults(id),
  updated_at     timestamptz not null default now()
);

create table public.usage_counters (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  month     date not null,                             -- first day of month
  metric    text not null check (metric in ('ai_extract', 'ai_qa', 'inbound', 'storage_bytes')),
  value     bigint not null default 0,
  primary key (user_id, month, metric)
);

create table public.audit_log (
  id          bigint generated always as identity primary key,
  vault_id    uuid,
  actor_id    uuid,
  action      text not null,                           -- 'member.invited', 'item.shared', 'account.export'
  target_type text,
  target_id   uuid,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_vault on public.audit_log(vault_id, created_at desc);

create table public.share_links (
  id          uuid primary key default gen_random_uuid(),
  vault_id    uuid not null references public.vaults(id),
  item_id     uuid not null references public.items(id),
  token_hash  text not null unique,
  hide_personal boolean not null default true,
  expires_at  timestamptz not null default now() + interval '7 days',
  revoked_at  timestamptz,
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);

-- 4.8 Reference data (read-only to users) ----------------------------------------------

create table public.warranty_defaults (
  id          serial primary key,
  category    text not null,
  brand       text,                                    -- null = category default
  part_name   text,
  months      smallint not null check (months between 1 and 240),
  source_note text,
  -- Not in the doc: "nulls not distinct", so there is only one category default (brand and part null)
  unique nulls not distinct (category, brand, part_name)
);

create table public.service_centres (
  id        serial primary key,
  brand     text not null,
  city      text,
  phone     text,
  whatsapp  text,
  url       text,
  verified_at date
);
create index service_centres_brand on public.service_centres(lower(brand));

-- 4.9 Triggers ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['profiles','vaults','vault_members','items','documents','coverages',
                           'renewals','service_events','claims','claim_events']
  loop
    execute format('create trigger %I_touch before insert or update on public.%I
                    for each row execute function public.touch_row()', t, t);
  end loop;
end $$;

-- New users get a profile and a personal vault.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  insert into public.profiles(id, display_name, email)
  values (new.id,
          left(coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1), 'Me'), 80),
          new.email);
  insert into public.vaults(kind, name, owner_id) values ('personal', 'My things', new.id) returning id into v;
  insert into public.vault_members(vault_id, user_id, role) values (v, new.id, 'owner');
  insert into public.entitlements(user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();
