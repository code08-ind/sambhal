# Sambhal: Database Design

| | |
| --- | --- |
| Version | 1.0 (draft) |
| Date | 5 December 2026 |
| Server database | Supabase Postgres (Mumbai region), free tier at launch |
| Device database | SQLite (expo-sqlite) with Drizzle ORM |
| File storage | Cloudflare R2 (private bucket); only metadata lives in Postgres |
| Related docs | 01_PRD.md, 03_API_DESIGN.md, 04_SYSTEM_DESIGN.md |

---

## 1. Principles

1. **Vault-scoped.** Every user-owned row carries `vault_id`. Access is decided by vault membership, enforced by row-level security (RLS).
2. **Offline-first.** The phone holds a full copy of the user's vaults. The server is the source of truth for merges and sharing.
3. **Soft delete.** Rows are never hard-deleted by the app. `deleted_at` marks a delete so it can sync. A nightly job purges rows deleted more than 30 days ago.
4. **Sync by sequence.** Every insert or update gets a new value from one global sequence (`server_seq`). Devices pull "everything after the last `server_seq` I saw".
5. **Small rows.** Files and raw OCR text live in R2, not in Postgres. This keeps the 500 MB free-tier database lasting longer.
6. **UUIDs created on the device.** Items can be created offline without waiting for the server.

## 2. Entity relationship overview

```mermaid
erDiagram
    profiles ||--o{ vault_members : "belongs to"
    vaults ||--o{ vault_members : has
    vaults ||--o{ vault_invites : has
    vaults ||--o{ items : contains
    vaults ||--o{ renewals : contains
    items ||--o{ documents : has
    items ||--o{ coverages : has
    items ||--o{ claims : has
    items ||--o{ service_events : has
    renewals ||--o{ documents : has
    claims ||--o{ claim_events : has
    coverages ||--o{ reminders : schedules
    renewals ||--o{ reminders : schedules
    profiles ||--o{ devices : registers
    profiles ||--o| inbound_addresses : owns
    inbound_addresses ||--o{ inbound_emails : receives
    documents ||--o{ ai_jobs : "processed by"
    profiles ||--o{ consents : gives
    profiles ||--o| entitlements : has
```

## 3. Conventions

| Convention | Rule |
| --- | --- |
| Primary keys | `uuid`, generated on the device (UUID v7 preferred for index locality), `gen_random_uuid()` as server default |
| Timestamps | `timestamptz`, stored in UTC; shown in the user's time zone (default Asia/Kolkata) |
| Dates without time | `date` (purchase date, coverage end date) |
| Money | `bigint` in paise (₹1 = 100), plus `currency char(3)` default `'INR'` |
| Sync columns | `created_at`, `updated_at`, `deleted_at`, `server_seq`, `updated_by` on every synced table |
| Names | `snake_case`, plural table names |
| Enums | Postgres enums for closed sets that rarely change; `text` with a check constraint where values may grow |

## 4. Schema (Postgres DDL)

### 4.1 Extensions, enums and helpers

```sql
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create sequence public.sync_seq;

create type vault_kind       as enum ('personal', 'family');
create type member_role      as enum ('owner', 'admin', 'member', 'viewer');
create type item_status      as enum ('active', 'sold', 'given_away', 'disposed');
create type document_kind    as enum ('invoice', 'warranty_card', 'manual', 'photo', 'policy', 'certificate', 'other');
create type coverage_kind    as enum ('warranty', 'extended_warranty', 'part_warranty', 'return_window', 'amc', 'insurance');
create type renewal_kind     as enum ('puc', 'vehicle_insurance', 'health_insurance', 'servicing', 'amc', 'subscription', 'id_document', 'other');
create type claim_status     as enum ('open', 'technician_visited', 'resolved', 'rejected', 'cancelled');
create type reminder_channel as enum ('push', 'email', 'whatsapp');
create type reminder_state   as enum ('scheduled', 'sent', 'skipped', 'failed');
create type consent_purpose  as enum ('ai_processing', 'email_ingest', 'analytics', 'marketing');
create type plan_code        as enum ('free', 'plus', 'family');
create type job_state        as enum ('queued', 'running', 'done', 'failed');
create type capture_source   as enum ('scan', 'upload', 'share', 'email', 'manual', 'voice', 'web');

-- Stamps server_seq on every write. updated_at keeps the device's edit time
-- (used for conflict resolution) but can never be in the future.
create or replace function public.touch_row() returns trigger
language plpgsql as $$
begin
  new.updated_at := least(coalesce(new.updated_at, now()), now());
  new.server_seq := nextval('public.sync_seq');
  new.updated_by := auth.uid();
  return new;
end $$;
```

### 4.2 Profiles, vaults and membership

```sql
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

create table public.vaults (
  id          uuid primary key default gen_random_uuid(),
  kind        vault_kind not null,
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
  role            member_role not null,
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

create table public.vault_invites (
  id          uuid primary key default gen_random_uuid(),
  vault_id    uuid not null references public.vaults(id) on delete cascade,
  token_hash  text not null unique,          -- sha256 of the invite token; the token is never stored
  role        member_role not null default 'member' check (role <> 'owner'),
  created_by  uuid not null references public.profiles(id),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_by     uuid references public.profiles(id),
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
```

### 4.3 Items, documents and coverages

```sql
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
  status          item_status not null default 'active',
  status_changed_at timestamptz,
  cover_document_id uuid,                              -- photo shown on cards
  source          capture_source not null default 'manual',
  notes           text check (char_length(notes) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  server_seq      bigint not null default nextval('public.sync_seq'),
  updated_by      uuid
);
create index items_vault_seq  on public.items(vault_id, server_seq);
create index items_vault_live on public.items(vault_id) where deleted_at is null;
create index items_name_trgm  on public.items using gin ((coalesce(name,'') || ' ' || coalesce(brand,'') || ' ' || coalesce(store_name,'')) gin_trgm_ops);

create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid references public.items(id),
  renewal_id      uuid,                                -- FK added after renewals
  kind            document_kind not null default 'invoice',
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
  source          capture_source not null,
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
create unique index documents_dedupe on public.documents(vault_id, sha256) where deleted_at is null;
-- One copy of a file per vault: the app shows "Duplicate warning - Same file" (no "Save anyway").
-- A softer match (same store, date and amount, different file) only warns and can be saved anyway.

create table public.coverages (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid not null references public.items(id),
  kind            coverage_kind not null,
  part_name       text,                                -- for part_warranty: "Compressor"
  provider        text,                                -- brand, retailer, insurer
  policy_no       text,
  starts_on       date not null,
  ends_on         date not null,
  terms_text      text check (char_length(terms_text) <= 8000),
  reminder_offsets smallint[] ,                        -- days before ends_on; null = use defaults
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
```

Coverage status is computed, not stored, so it never goes stale:

```sql
create or replace function public.coverage_status(ends_on date, today date default current_date)
returns text language sql immutable as $$
  select case
    when ends_on < today then 'expired'
    when ends_on <= today + 30 then 'expiring'
    else 'covered' end
$$;
```

### 4.4 Renewals, service history and claims

```sql
create table public.renewals (
  id              uuid primary key default gen_random_uuid(),
  vault_id        uuid not null references public.vaults(id),
  item_id         uuid references public.items(id),    -- optional link, e.g. car insurance to the car
  kind            renewal_kind not null,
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
  provider      text check (char_length(provider) <= 120),   -- technician or centre (19 Dec 2026)
  note          text check (char_length(note) <= 2000),
  under_warranty boolean not null default false,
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
  status        claim_status not null default 'open',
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
  status      claim_status not null,
  channel     text check (channel in ('call', 'whatsapp', 'email', 'pdf', 'in_person')),
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  server_seq  bigint not null default nextval('public.sync_seq'),
  updated_by  uuid
);
create index claim_events_vault_seq on public.claim_events(vault_id, server_seq);
```

### 4.5 Reminders and devices

Devices schedule their own local notifications from coverages and renewals. The server keeps only **upcoming** push reminders as a backup, and deletes sent rows after 30 days.

```sql
create table public.reminders (
  id            uuid primary key default gen_random_uuid(),
  vault_id      uuid not null references public.vaults(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  coverage_id   uuid references public.coverages(id) on delete cascade,
  renewal_id    uuid references public.renewals(id) on delete cascade,
  fire_at       timestamptz not null,
  channel       reminder_channel not null default 'push',
  state         reminder_state not null default 'scheduled',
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
```

### 4.6 Email ingestion and AI jobs (server only)

```sql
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
  state         job_state not null default 'queued',
  input_tokens  integer,
  output_tokens integer,
  cost_micro_usd integer,
  error         text,
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index ai_jobs_user_month on public.ai_jobs(user_id, created_at);
```

### 4.7 Consent, entitlements, usage and audit

```sql
create table public.consents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  purpose      consent_purpose not null,
  granted      boolean not null,
  notice_version text not null,                        -- which privacy notice the user saw
  created_at   timestamptz not null default now()      -- append-only history
);
create index consents_latest on public.consents(user_id, purpose, created_at desc);

create table public.entitlements (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  plan           plan_code not null default 'free',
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
  show_price   boolean not null default false,  -- what the page shows besides the basics
  show_service boolean not null default true,
  show_serial  boolean not null default false,
  opened      integer not null default 0,
  expires_at  timestamptz not null default now() + interval '7 days',  -- at most 31 days
  revoked_at  timestamptz,
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);
```

### 4.8 Reference data (read-only to users)

```sql
create table public.warranty_defaults (
  id          serial primary key,
  category    text not null,
  brand       text,                                    -- null = category default
  part_name   text,
  months      smallint not null check (months between 1 and 240),
  source_note text,
  unique (category, brand, part_name)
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
```

### 4.9 Triggers

```sql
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
```

New users get a profile and a personal vault from a trigger on `auth.users`:

```sql
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into profiles(id, display_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), new.email);
  insert into vaults(kind, name, owner_id) values ('personal', 'My things', new.id) returning id into v;
  insert into vault_members(vault_id, user_id, role) values (v, new.id, 'owner');
  insert into entitlements(user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();
```

An account made with a phone number (FR-AUTH-7) starts with no email. When it adds one, the trigger `on_auth_user_email_changed` copies the confirmed address to `profiles.email` (`20261221100000_phone_sign_in.sql`); a profile's email is never changed by the device.

## 5. Row-level security

RLS is enabled on every table in `public`. Server-only tables (`inbound_emails`, `ai_jobs`, `usage_counters`, `audit_log`, `reminders`) have no client policies; only Edge Functions using the service role can touch them.

```sql
create or replace function public.vault_role(v uuid) returns member_role
language sql stable security definer set search_path = public as $$
  select role from vault_members
  where vault_id = v and user_id = auth.uid() and deleted_at is null
$$;

create or replace function public.can_read(v uuid) returns boolean
language sql stable as $$ select public.vault_role(v) is not null $$;

create or replace function public.can_write(v uuid) returns boolean
language sql stable as $$ select public.vault_role(v) in ('owner', 'admin', 'member') $$;

-- Same four policies on every vault-scoped table.
alter table public.items enable row level security;
create policy items_select on public.items for select using (public.can_read(vault_id));
create policy items_insert on public.items for insert with check (public.can_write(vault_id));
create policy items_update on public.items for update using (public.can_write(vault_id)) with check (public.can_write(vault_id));
-- No delete policy: clients soft-delete by setting deleted_at.

-- Profiles: users see themselves and co-members of their vaults.
alter table public.profiles enable row level security;
create policy profiles_self on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_comembers on public.profiles for select using (
  exists (select 1 from vault_members a join vault_members b on a.vault_id = b.vault_id
          where a.user_id = auth.uid() and b.user_id = profiles.id
          and a.deleted_at is null and b.deleted_at is null));

-- Membership changes go through Edge Functions only (invite, join, leave, change role).
alter table public.vault_members enable row level security;
create policy members_select on public.vault_members for select using (public.can_read(vault_id));

-- Reference data: readable by any signed-in user.
alter table public.warranty_defaults enable row level security;
create policy wd_read on public.warranty_defaults for select to authenticated using (true);
```

RLS rules of thumb:

- Every policy goes through `can_read` or `can_write`, so membership logic lives in one place.
- `security definer` helpers set `search_path` to avoid hijacking.
- Indexes on `vault_members(user_id)` and `(vault_id, user_id)` keep policy checks fast.
- Tests in CI try every table as a non-member, a viewer and a member (see 05_TECH_STACK.md).

## 6. Device database (SQLite)

The device mirrors the synced tables with the same column names, so one set of TypeScript types (generated from Drizzle) serves both sides.

| Device table | Mirrors | Notes |
| --- | --- | --- |
| `profiles`, `vaults`, `vault_members` | Same | Read-only on the device except own profile |
| `items`, `documents`, `coverages`, `renewals`, `service_events`, `claims`, `claim_events` | Same | Full read and write |
| `local_files` | Device only | `document_id`, local path, `upload_state`, retry count |
| `outbox` | Device only | Pending changes: `id`, `table`, `row_id`, `op` (upsert or delete), `payload`, `created_at`, `attempts` |
| `sync_state` | Device only | `last_pull_seq`, `last_push_at`, `schema_version` |
| `scheduled_notifications` | Device only | Local notification id per coverage or renewal offset, so they can be cancelled and rescheduled |
| `search_index` | Device only | FTS5 virtual table over item name, brand, model, serial, store and OCR text |

```sql
-- Device-side full-text search (SQLite FTS5).
create virtual table search_index using fts5(
  item_id unindexed, name, brand, model, serial_no, store_name, ocr_text,
  tokenize = 'unicode61 remove_diacritics 2'
);
```

`unicode61` handles Devanagari word boundaries well enough for Hindi item names. Searches use prefix matching (`फ्रि*`, `fri*`).

## 7. Sync model

1. **Push.** The device sends outbox rows in batches of up to 200, each with `base_seq` (the `server_seq` it last saw for that row). The server applies each with an upsert under RLS. If the server row has changed since (`server_seq > base_seq`), the two are merged field by field: the device also sends `base`, the fields it changed as they were before, so changes to different fields both stay. Where both changed the same field, the later `updated_at` (device edit time) wins; a losing version is kept in the device's conflict log for 7 days. Fields that only make sense together count as one (`sync_field_group`: a warranty's start and end, a renewal's due date and history). Without `base` (new rows, the web dashboard, older apps) the later edit wins for all the fields sent. Exceptions:
   - `deleted_at` always wins (a delete is never undone by an older edit).
   - Membership and role changes are server-only.
2. **Pull.** The device asks for rows with `server_seq > last_pull_seq` across its vaults, in pages of 500, then stores the highest `server_seq` it received.
3. **Files.** Document rows sync first with `upload_state = 'pending'`. The file uploads separately through a signed URL; then the row is updated to `uploaded`.

Details of the endpoints are in 03_API_DESIGN.md.

## 8. File storage layout (Cloudflare R2)

| Object | Key pattern |
| --- | --- |
| Document file | `v/{vault_id}/d/{document_id}.{pdf|jpg|png|webp}` |
| Thumbnail (320 px WebP) | `v/{vault_id}/t/{document_id}.webp` |
| OCR text | `v/{vault_id}/o/{document_id}.txt` |
| Claim kit | `v/{vault_id}/k/{claim_id}.pdf` |
| Raw inbound email | `inbound/{user_id}/{inbound_email_id}.eml` (lifecycle delete after 30 days) |
| Export bundle | `exports/{user_id}/{export_id}.zip` (lifecycle delete after 7 days) |

- The bucket is private. Every read and write uses a signed URL valid for 10 minutes, issued by an Edge Function after an RLS check.
- Keys contain only IDs, never names or other personal data.

## 9. Retention and deletion

| Data | Kept for |
| --- | --- |
| Soft-deleted rows | 30 days, then purged by a nightly job |
| Files of deleted documents | Deleted from R2 in the same purge |
| Sent reminders | 30 days |
| Raw inbound emails | 30 days |
| AI job records | 12 months (cost tracking), without document content |
| Consents | Kept for as long as the account exists, plus 1 year as proof |
| Audit log | 1 year |
| Account deletion | All rows and files erased within 30 days; backups age out within 35 days |

## 10. Backups (free tier)

Supabase Free has no backups, so a scheduled job does it:

- **Nightly** `pg_dump` of the `public` schema (custom format), compressed and encrypted with `age`, uploaded to a separate R2 bucket (`sambhal-backups`) with a 35-day lifecycle rule.
- Runs in GitHub Actions on a schedule, using a read-only database role.
- **Restore drill** once before beta exit and then every quarter, into a scratch Supabase project.
- After moving to Supabase Pro, keep the job as a second copy.

## 11. Capacity on the free tier (estimate)

| Assumption | Value |
| --- | --- |
| Items per active user | 30 |
| Documents | 40 |
| Coverages | 45 |
| Renewals | 8 |
| Other rows (claims, events, reminders, members) | 60 |
| Average row plus index size | About 350 bytes |
| Database per user | About 65 KB |

So 500 MB holds very roughly **6,000 to 7,000 users** before indexes and bloat are tuned. This is an estimate to check against real data during beta. The upgrade trigger (database above 400 MB) gives about 1,000 users of warning.

## 12. Migrations

- Migrations live in `supabase/migrations` as plain SQL (the Supabase CLI's default folder), applied with the Supabase CLI; seed data in `supabase/seed.sql`, pgTAP tests in `supabase/tests`.
- Every migration is forward-only and backward-compatible for one app version (add columns as nullable first, backfill, then tighten).
- Device schema changes use Drizzle migrations bundled in the app, run at start-up before sync.
- `sync_state.schema_version` blocks a device from pushing if its schema is older than the server's minimum; the app asks the user to update.

### 12.1 Built in Phase 1 (13 December 2026)

The schema above is in `supabase/migrations/20261213100000_schema.sql` and the security rules in `20261213100100_rls.sql`. These changes were made while building them; the SQL marks each one "Not in the doc".

| Change | Why |
| --- | --- |
| `guard_vault_scope` trigger on every vault table | A row must be in the same vault as the rows it points to (a coverage in vault A can't point at an item in vault B), and clients can't change `vault_id`; moving goes through `item-move`, which moves the children too |
| Profiles: `select` and `update` for yourself, not `for all` | `for all` would let a user delete their own profile row |
| `vaults`: members can read; no client insert or update | The doc gave no vault policy; vaults are created and renamed through functions (`vault-create`) |
| `entitlements` and `consents`: users can read their own | So the app can show the plan and consent history; writes stay server-only |
| `service_centres`: readable by signed-in users | Same as `warranty_defaults` |
| Privileges: everything revoked from `anon` and `authenticated`, then granted per table | Supabase grants all tables to both roles by default; now a new table is closed until a migration opens it |
| `unique nulls not distinct` on `warranty_defaults` | Otherwise several category defaults (brand and part both null) could exist |
| Indexes on `profiles(server_seq)` and `vault_members(vault_id, server_seq)` | For `sync-pull` |
| `handle_new_user` names the profile `Me` when there is no name or email | `display_name` is required |
| Functions use `set search_path = ''` | Supabase's linter asks for it |

Tests: `supabase/tests` (pgTAP) checks each vault table as owner, member, viewer and non-member, plus profiles, membership, plan, server-only tables, signed-out callers and the triggers. Run them with `pnpm db:start` then `pnpm db:test`. The local stack uses ports 563xx (API on 56321, database on 56322), so it can run beside other local Supabase projects.

Seed: `warranty_defaults` starts with a 12-month default for appliances, electronics, gadgets and furniture. Brand and part rows are added once checked against real warranty cards.

### 12.2 Phase 2 additions (14 December 2026)

- `items.archived_at timestamptz` (`20261214100000_items_archive.sql`; device migration `0002_items_archive`). Archive (FR-ITEM-1, the Item actions sheet) hides an item from lists and stops its reminders, keeps its bills, and can be undone. It is separate from `status`, which says what happened to the thing (sold, given away, disposed). Sync picks the column up by itself.
- Item categories stay the six in `items.category`. The designs disagree here (Add item shows "Kitchen appliance / Home appliance / Electronics / Vehicle"; Filters adds "Home services, Insurance, Documents", which are renewal kinds); the app uses the six everywhere.

- `profiles.reminder_defaults` now also holds `owned_types`: the tiles picked on What do you own (FR-AUTH-4), as keys from `packages/shared/src/ownedTypes.ts` (`fridge`, `ac`, `washing_machine`, `tv`, `phone`, `laptop`, `car`, `bike`, `water_purifier`, `inverter`, `health_insurance`, `other`). Readers ignore unknown keys. MVP steps 2 and 4 use them to suggest items and renewal reminders (each key maps to an item category and renewal kinds in that file).


- `renewals.history jsonb not null default '[]'` (`20261214110000_renewal_history.sql`; device migration `0003_renewal_history`): past renewals, newest first, each `{ done_on, due_on, amount_paise }`, at most 200. Mark as renewed (FR-REN-3) adds one; `last_done_on` stays the newest entry's day. Renewal Detail shows them as History.
- Device only: `scheduled_notifications.signature` (title, body and link the reminder was scheduled with), so a renamed item or a language change rewrites its scheduled reminders. Snoozes ("Remind tomorrow") are kept in the phone's key-value store, not in the database.
- `profiles.reminder_defaults` also holds `offsets` (days before for each group: `warranty`, `return_window`, `insurance`, `other_renewal`), `time` ('HH:MM', default 09:00) and `family` (boolean, default true). Missing keys mean the PRD defaults (`packages/shared/src/reminders.ts`).

### 12.3 Planned for MVP step 6 (added 14 December 2026)

- `feedback` (FR-SET-6): `id uuid`, `user_id uuid` (references profiles), `kind text` ('bug', 'issue', 'idea'), `message text` (1 to 4000 characters), `reply_email text` (optional), `app_version text`, `platform text`, `os_version text`, `device_model text`, `language text`, `screenshot_key text` (optional, once file storage exists), `created_at`. RLS: a signed-in user can insert rows with their own `user_id` and read their own; nobody can update or delete from the app. Not synced; the phone keeps a queue and sends when online.
- `app_releases` (FR-SET-7): `platform text` ('android', 'ios'), `latest_version text`, `min_supported_version text`, `notes_en text`, `notes_hi text`, `released_at`. Readable by anyone (also before sign-in), written only by the team.
- `notices` (22 Dec 2026, `20261222200000_notices.sql`): news from the team, shown as a card on Home until its `ends_at` or OK: `kind` ('problem', 'policy', 'news'), title and body in both languages, and optionally the `page` that says more ('privacy', 'terms'). The team adds a row in Supabase; anyone reads the ones that are on now. The privacy policy and the terms promise to tell people about changes in the app first: this is how. When the server itself is down no notice can arrive; the app then says it is offline.
- Built 14 Dec 2026: `20261214120000_settings.sql` adds `feedback`, `app_releases` and the `consents` insert policy as planned above (pgTAP: `supabase/tests/settings.test.sql`).

- Feedback from the website and by email (23 Dec 2026, `20261223160000_feedback_mail.sql`; pgTAP: `feedback_mail.test.sql`): `user_id` may be empty. `send_feedback` takes a message from anybody, at most 60 an hour in all; `platform` is 'web' when it is about the website and empty when it is about the app. `feedback_mail` (server only) says which messages the team has been emailed; `feedback_to_mail` gives the rest, at most 20 emails a day, so a flood can't use up the emails that log-in codes need. Messages without an account are deleted after a year. `send_feedback` returns the message's id, and `feedback_web_picture` (server only) says whether a picture may go with it (`20261223180000_feedback_web_picture.sql`).
- Copy to the writer (25 Dec 2026, `20261225180000_feedback_copy.sql`; pgTAP: `feedback_copy.test.sql`): `feedback_copy` (server only) says which messages their writer has been emailed about. `feedback_to_copy` gives the rest, at most 2 a day per address and 30 a day in all; messages from before the migration are left out. The ticket number is not stored: it is `SB-` and the last 8 characters of the message's id (`packages/shared/src/ticket.ts`).

### 12.3a Direct table access (15 December 2026)

`20261215120000_review_fixes.sql` (pgTAP: `review_fixes.test.sql`): signed-in users may update only the profile columns a device may change, and the `items_limit` trigger applies the free plan's item limit to any insert or undelete, not only through `sync_push`.

### 12.4 WhatsApp forwarding (FR-CAP-10, built 15 December 2026)

`20261215100000_whatsapp.sql`; pgTAP: `supabase/tests/whatsapp.test.sql`. `capture_source` gets `'whatsapp'` (and the phone's `source` lists).

- `forwarded_bills`: bills waiting for review. They are **not** items until the user saves them on Check details, so nothing half-filled shows in lists, reminders or the item limit. Columns: `id`, `user_id`, `channel` ('whatsapp', 'email'), `title`, `body` (caption or message), `file_name`, `mime_type`, `media_id` (Meta's), `file_key` (R2, later), `state` ('new', 'saved', 'discarded'), `item_id` (no foreign key: the item may sync later), `received_at`. RLS: a user reads their own and changes only `state` and `item_id`. Not synced; the phone reads the new ones after each sync and keeps a copy. Forwarded emails (FR-CAP-6) will use the same table in place of `inbound_emails.draft_item_id`.
- `whatsapp_links`: `user_id` (primary key), `wa_user_id` (unique; Meta's business-scoped user id, which every webhook carries), `phone` (may be null: WhatsApp hides it for people with a username; only shown in Settings), `linked_at`. A user reads and deletes (unlinks) their own.
- `whatsapp_link_codes` (server only): 6-character one-time `code`, one per user, 15 minutes.
- `whatsapp_messages` (server only): `wamid` (primary key, so a repeat is ignored), `user_id` (null when the sender isn't linked; nothing about them is kept), `outcome`, `received_at`.
- Functions: `new_whatsapp_link_code()` and `forwarding_status()` for the app; `whatsapp_receive(msg)` for the webhook (service role) does the repeat check, linking, consent, quota and insert in one transaction, so a failure leaves nothing behind and Meta's retry starts clean. `usage_counters` metric `inbound` counts email and WhatsApp together, by month on India time.
- For `cron-purge` (with the hosted accounts): delete `whatsapp_messages` and reviewed `forwarded_bills` after 30 days.

### 12.5 Family vaults (FR-FAM-1 to 6, built 18 December 2026)

In `supabase/migrations/20261218100000_family.sql`; tests in `supabase/tests/family.test.sql`.

- A person is in one family vault at a time, owned or joined (`vaults_one_family`, `family_of`), with at most 6 members.
- `can_own_family(uid)` says who may create one. Since `20261224220000_paid_rules.sql` (24 December 2026): people with their own Family plan. A family made before that, or whose owner's plan ended, stays as it is. The vault can be handed only to somebody with the Family plan while its owner has one (`family_plan_owner`). Tests in `supabase/tests/paid_rules.test.sql`.
- `items.created_by`: who added an item, set by a trigger and never by a device. Existing items got their vault's owner.
- `moved_rows` (server only): an item or renewal that left a vault. `sync_pull` returns `removed_rows` from it, so members who can't see the new vault drop their copy.
- `vault_invites`: owners and admins can read the waiting ones (not `token_hash`). An invite is for one person; its role can change until it is used.
- Anyone who can edit the family's things can also move them out, as they could delete them. `audit_log` says who did.
- Moving (`move_rows`) takes coverages, documents, linked renewals, service records, claims and claim events along. `remind_user_ids` is cleared, because the people change. A bill the other vault already has stops the move (`duplicate_file`). Documents with `upload_state = 'uploaded'` keep their `file_key`: once R2 exists, moving must copy the file too.
- A member who leaves or is removed comes off every `remind_user_ids` list; an emptied list goes back to null (everyone), so no reminder goes silent.
- The owner must hand over before leaving. An owner who is alone takes everything back to their own vault, and the family vault closes. Deleting an account hands the vault to the longest-standing admin, else member, else viewer (`family_on_account_delete`).
- `sync_push`: the item limit follows the plan of the vault's owner, whoever adds the item. A `vault_id` that is out of date (the item moved since the device last synced) no longer loses the edit, and new rows go to the vault their item is in.

### 12.6 Email forwarding (FR-CAP-6, built 18 December 2026)

`20261218120000_email_forwarding.sql`; pgTAP: `supabase/tests/email_forwarding.test.sql`.

- Emailed bills go to `forwarded_bills` with `channel = 'email'` and `file_key` (R2). Each PDF or photo is one bill; an email without one is kept as text. Each counts towards `inbound.monthly`; an email with more files than the month has left is refused whole.
- `inbound_addresses`: one per user, made by `forwarding_address()` when they turn it on (`amitk.7x2q9b`). `forwarding_address(true)` replaces it, and the old one stops at once. Only the account's own email may send to it (`allowed_from` is there for more, but nothing fills it yet). `target_vault` isn't used: the vault is chosen on Check details.
- `inbound_emails` only remembers which messages were handled and how it went (`reject_reason`). `subject`, `raw_key` and `draft_item_id` stay empty: the raw email is never kept.
- `email_receive(msg)` (service role) does it all in one transaction and returns `saved`, `repeat`, `refused`, `consent_off`, `quota` or `empty`. An unknown address and a wrong sender get the same answer, so addresses can't be probed.
- For `cron-purge`: delete `inbound_emails` and reviewed `forwarded_bills` after 30 days. R2 deletes the files after 90 days by itself (a bucket rule); a saved bill is on the phone by then.

### 12.7 Website waitlist (FR-WEB-1, built 18 December 2026)

`20261218140000_waitlist.sql`. `waitlist` (server only): `email` (primary key), `language`, `created_at`. The website calls `join_waitlist(email, language)` without signing in; it never says whether an address was already there, and stops at 500 new ones an hour, for everyone together: if that is ever abused, add a Cloudflare rate limit in front. Delete the rows once everyone has been written to: the privacy policy promises it.

### 12.8 Nightly purge (built 18 December 2026)

`20261218160000_purge.sql`; pgTAP: `supabase/tests/purge.test.sql`. `pg_cron` runs `purge()` every night at 03:30 IST. The privacy policy (`apps/web/src/legal.ts`) promises these times: change both together.

| What | When |
| --- | --- |
| Deleted accounts, with their own vaults, login and everything else (`erase_account`) | 29 days after deletion: a day early, so "within 30 days" always holds and sign-in is still blocked. What they shared stays with the family |
| Deleted items, bills, warranties, renewals and claims | Blanked after 30 days, not removed: a phone that was off for months must still hear they are gone, or it would bring them back. Blanking syncs, so phones lose the old words too |
| Forwarded bills | 30 days if saved or discarded, 90 if never reviewed |
| `inbound_emails`, `whatsapp_messages`, ended invites, past reminders | 30 days |
| `audit_log` | 1 year |
| Supabase's own log of log-ins (`auth.audit_log_entries`, with emails and phone numbers) | With the account (a trigger on `auth.users`); 90 days for everyone else |

- An account that can't be erased doesn't stop the others and is tried again the next night. `purge_runs` keeps the counts of each run (no personal data): no row for a day, or `failed` above 0, needs looking at (`health.yml`).
- Each step of the purge stands alone (`20261222121000_erasure.sql`): one that fails is named in `purge_runs.problems` and in `health_problems()`, and doesn't undo the accounts already erased.
- `files_to_delete` collects the keys of stored files whose document is gone. Nothing stores files yet; with R2, add the job that deletes them.
- Not covered: the waitlist (delete it by hand once everyone has been written to), and backups: `backup.yml` keeps them 5 days at most (an R2 rule), because an account erased on day 30 must be gone from them by day 35.

### 12.9 AI bill reading (FR-CAP-7, built 19 December 2026)

`20261219100000_ai_reading.sql`; pgTAP: `supabase/tests/ai_reading.test.sql`. `ai_start` checks the `ai_processing` consent, 10 a minute and the month's quota (`ai_monthly_limit`: 0 on Free since `20261223170000_ai_paid_only.sql`, 300 paid), counts one reading and logs an `ai_jobs` row; `ai_finish` records how it went and gives a failed reading back. `ai_usage` tells the app what is left. The bill and what was read are never stored.

### 12.10 Server reminders (FR-REM-4, built 19 December 2026)

`20261219120000_push_reminders.sql`; pgTAP: `supabase/tests/push_reminders.test.sql`.

- Every phone makes its own reminders after each sync. A push goes only to a phone that can't know: `devices.last_pull_seq` is older than the deadline's last change (or than the person joining that vault), or the phone wasn't opened for 30 days. In that last case both can show; a double is better than a miss.
- There is no nightly plan (04_SYSTEM_DESIGN.md 3.3 had one): `claim_due_reminders` works out what is due every 15 minutes, so a changed date needs no repair. It writes a `reminders` row to claim each one; a run that dies is taken up again after 10 minutes, three times at most, for up to 2 hours.
- Each claim takes a part of what is waiting (`20261222120000_reminder_batches.sql`): about 400 phones, or 50 WhatsApp messages. The API gives 1,000 rows at most, so more would be marked as taken and lost. `cron-reminders` claims again until nothing is left, and calls `reminders_sent` after each batch it sends.
- Who, which days and what time follow the same rules as the phone (`packages/shared/src/reminders.ts`, `remindsUser`): change both together.
- `claim_new_bills`: one push when forwarded bills arrive, outside quiet hours (`forwarded_bills.notified_at`).
- `register_device` and `forget_device` are for the app; a token belongs to one phone. `push_tickets` holds what Expo accepted until its receipt is read; a phone Expo no longer knows loses its token.
- `call_cron('cron-reminders')` runs every 15 minutes with `pg_cron` and `pg_net`, and does nothing until `functions_url` and `cron_secret` are in Supabase's vault.

### 12.11 File backup (built 20 December 2026)

`file_uploads` holds uploads that were allowed and not confirmed yet: they count towards the owner's storage for an hour, and after a day the clean-up deletes whatever arrived. `storage_limit(plan)` and `storage_held(user)` work out the space. See 03_API_DESIGN.md section 5.

### 12.12 Share links (FR-SHR-3, built 20 December 2026)

Only `sha256(token)` is kept. A link works while it isn't stopped or past its time, its item isn't deleted, and its maker may still change the item (`share_link_works`). It follows its item to another vault. Ended links are deleted after 30 days.

### 12.13 Questions about cover (FR-CLM-6, built 20 December 2026)

`20261220160000_ai_ask.sql`. `ai_start`, `ai_finish` and `ai_usage` now take the kind of work; questions and complaint letters share one count (`ai_qa`, limit `ai_qa_limit`: 0 on Free and 100 paid since 23 Dec 2026, before that 20 a month for everyone in the beta, 100 paid). `ai_jobs.helpful` holds the thumbs. Pasted terms are in `coverages.terms_text`.

### 12.14 Service centres (built 20 December 2026)

`20261220180000_service_centres.sql`. `service_centres` gains `name` and `address` for a centre in a city (both empty for a brand's all-India line). Row-level security gives out only rows with `verified_at`. Filled from `supabase/service_numbers.csv` by `scripts/service-numbers.mjs`, which leaves out lines without a date.

Since 24 December 2026 (`20261224120000_numbers_from_site.sql`): `seen_at` is the day a number was read on the brand's own website. The app reads `brand_numbers()`, which gives out those too, and marks them as not checked; the table itself still gives out only checked ones, for older versions of the app. Changing a number empties `seen_at`.

### 12.15 Monthly summary and WhatsApp reminders (FR-REM-6, FR-REM-7, built 20 December 2026)

`20261220200000_messages.sql`; pgTAP: `supabase/tests/messages.test.sql`. `message_prefs` holds the choices (both off at first) and the summary's state. `claim_digests` takes the people due: the 1st from 9:00 in their time zone, the 2nd if that was missed, three tries. `reminders_firing` has the timing rules, shared by `claim_due_reminders` (push) and `claim_due_whatsapp` (ten a day per person at most). `messages_allowed` says who may have them: everyone during the beta, paid plans at launch.

### 12.16 Extra-private things (built 21 December 2026)

`20261221120000_extra_private.sql`; pgTAP: `supabase/tests/extra_private.test.sql`. A `sealed` column on `items`, `coverages`, `documents`, `service_events`, `claims`, `claim_events` and `renewals` holds the encrypted private columns; `guard_sealed` (a trigger on each) puts placeholders in the readable ones (a private renewal's `history` too), refuses an unsealed row that belongs to a private thing and, through `refuse_readable`, words sent into a sealed row without a new sealed copy (sync_push answers `must_be_sealed` with the server's row), and keeps private things in their owner's own vault. `guard_file_fields` lets a bill's size and fingerprint change only as `e2e_encrypted` does, and then gives it a new `file_key`: the old thumbnail and OCR text go on `files_to_delete` at once, and the old file waits in `files_retiring` until `file_upload_done` for the new one (or the bill is deleted) moves it there (`retire_files`). `private_keys` (the key locked with the recovery code) and `key_requests` (a new phone asking another) are closed tables, reached only through their functions. How it works: 03_API_DESIGN.md section 14. On the phone, the same tables have `sealed` and `locked` (and `cipher_sha256`, `cipher_bytes` on documents), migration `0007_extra_private.sql`, which also keeps private things out of the search index.

After the review of 22 December: `20261222150000_extra_private_review.sql`; pgTAP: `supabase/tests/extra_private_review.test.sql`.

- `sync_push` refuses a change of `sealed` made from an older sealed copy (`stale_sealed`, with `server_row`).
- `drop_forwarded(item)`, run by triggers when a thing or a bill becomes private (and once for those that were): deletes the thing's `forwarded_bills` rows, queues their files for deletion, and blanks the sender, subject and raw file of the `inbound_emails` they came from.
- `blank_deleted_rows` empties `sealed` too, so a deleted private row leaves nothing behind.
- `private_keys_old` (closed): copies of the key locked with a replaced recovery code, for 7 days. `private_key_renew(locked, key_id)` answers `saved`, `sign_in`, `other_key` or `too_many`; `private_key_get` adds the old copies as `older`; the cron job `old-recovery-codes` (22:40 UTC) deletes expired ones.

On the phone, migration `0008_private_marks.sql`: `seal_n` (the newest count seen) on the seven tables, `kept_private` on items and documents (0 never, 1 private, 2 turned off by the person here), and `items.off_seq` (the server says it is off, and the person hasn't answered). None of these is ever sent.

### 12.17 Limits (22 December 2026)

`20261222122000_limits.sql`; pgTAP: `supabase/tests/settings.test.sql` and `security.test.sql`. `rate_counts` (server only) holds the current minute's calls for each person and kind; a row is used again, so there is nothing to clean up. `guard_daily_rows` limits feedback and consents by the day and sets their `created_at`: a consent's time is proof, so it is the server's. The numbers are in 03_API_DESIGN.md section 2.4.

### 12.18 A helper's phone number (23 December 2026)

`20261223120000_helper_phones.sql`; pgTAP: `supabase/tests/helper_phones.test.sql`. `helper_phones` holds the number a helper chose to show the person they help ("Call Amit", FR-FAM-5), one for each person helped. It is not a column of `vault_members`, because every member's phone gets a copy of those rows: only the helper and the person helped can read it, and it isn't part of sync. A trigger on `vault_members` deletes it however the help ends.

### Paid plans (23 December 2026, `20261223200000_payments.sql`)

`subscriptions` (one row for each checkout opened; kept without the person after an account is erased) and `payment_plans` (Razorpay's id for each price). Both are for the server only. `subscription_apply` notes what Razorpay says, `plan_refresh` works out `entitlements` from it, and `plan_status` is what the screens show. A plan given by hand in `entitlements` (any `source` but `razorpay`) is left alone until its owner buys one.

### Free plan tries (25 December 2026, `20261226100000_free_plan_tries.sql`)

Tries are counted in `usage_counters` under the month `2000-01-01` (`once()`), so they never start again. `ai_limit(what, plan)` gives the limits, `ai_jobs.free_try` marks a job that used one (given back if it fails), and `whatsapp_tries_left(uid)` is null when there is no limit.

`20261226110000_family_shared_ai.sql`: everybody on a Family plan shares one count of AI, kept under the one who pays (`ai_payer(uid)`). `ai_jobs.counted_for` says which count a job was in, so a failed one is given back there. Somebody with a paid plan of their own keeps their own count.

### Google Play's reviewers (26 December 2026, `20261226200000_review_account.sql`)

`review_tries` counts tries at the reviewers' fixed code (`review_take()`: 20 an hour, older rows go). `review_deleted(address)` finds the account when a reviewer deleted it, and `review_plan(uid)` gives it the Family plan. All for the server only; pgTAP: `supabase/tests/review_account.test.sql`.
