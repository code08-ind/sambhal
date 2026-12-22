// Device database (docs/02_DB_DESIGN.md section 6). Synced tables mirror the server tables with the
// same snake_case names, so rows from sync-pull are stored as they arrive and pushed back as they are.
// SQLite types: uuid, date and timestamp columns are text (ISO strings); arrays and jsonb are JSON text;
// booleans are 0/1.
import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/** Columns every synced table has */
const syncColumns = {
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
  deleted_at: text('deleted_at'),
  /** 0 until the server has accepted the row */
  server_seq: integer('server_seq').notNull().default(0),
  updated_by: text('updated_by'),
};

/**
 * Extra-private things (src/features/private): `sealed` is the server's encrypted copy of the private
 * columns, or, on an item, 'pending' once it is made private here and not yet sealed. `locked` (this
 * phone only) is 1 while the row can't be opened because this phone doesn't have the key yet.
 * `seal_n` (this phone only) is the newest count seen inside a sealed copy of the row: an older copy
 * from the server isn't taken.
 */
const privateColumns = {
  sealed: text('sealed'),
  locked: integer('locked').notNull().default(0),
  seal_n: integer('seal_n').notNull().default(0),
};
/**
 * This phone's own memory that a thing or a bill was private (never sent, and never cleared by what
 * the server says): 1 private, 2 turned off by the person here, 0 neither (features/private/rows.ts).
 */
const keptPrivate = () => integer('kept_private').notNull().default(0);

// Server tables ------------------------------------------------------------------------------------

export const profiles = sqliteTable('profiles', {
  id: text('id').primaryKey(),
  display_name: text('display_name').notNull(),
  email: text('email'),
  language: text('language', { enum: ['en', 'hi'] })
    .notNull()
    .default('en'),
  ui_mode: text('ui_mode', { enum: ['standard', 'simple'] })
    .notNull()
    .default('standard'),
  theme: text('theme', { enum: ['system', 'light', 'dark', 'high_contrast'] })
    .notNull()
    .default('system'),
  time_zone: text('time_zone').notNull().default('Asia/Kolkata'),
  quiet_start: text('quiet_start').notNull().default('21:00:00'),
  quiet_end: text('quiet_end').notNull().default('08:00:00'),
  reminder_defaults: text('reminder_defaults', { mode: 'json' })
    .$type<Record<string, unknown>>()
    .notNull()
    .default(sql`'{}'`),
  ...syncColumns,
});

export const vaults = sqliteTable('vaults', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: ['personal', 'family'] }).notNull(),
  name: text('name').notNull(),
  owner_id: text('owner_id').notNull(),
  ...syncColumns,
});

export const vault_members = sqliteTable(
  'vault_members',
  {
    vault_id: text('vault_id').notNull(),
    user_id: text('user_id').notNull(),
    role: text('role', { enum: ['owner', 'admin', 'member', 'viewer'] }).notNull(),
    gets_reminders: integer('gets_reminders', { mode: 'boolean' }).notNull().default(true),
    managed_by: text('managed_by'),
    joined_at: text('joined_at').notNull(),
    updated_at: text('updated_at').notNull(),
    deleted_at: text('deleted_at'),
    server_seq: integer('server_seq').notNull().default(0),
    updated_by: text('updated_by'),
  },
  (t) => [primaryKey({ columns: [t.vault_id, t.user_id] })],
);

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    vault_id: text('vault_id').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull().default('other'),
    room: text('room'),
    brand: text('brand'),
    model: text('model'),
    serial_no: text('serial_no'),
    purchase_date: text('purchase_date'),
    delivery_date: text('delivery_date'),
    price_paise: integer('price_paise'),
    currency: text('currency').notNull().default('INR'),
    store_name: text('store_name'),
    store_gstin: text('store_gstin'),
    order_ref: text('order_ref'),
    status: text('status', { enum: ['active', 'sold', 'given_away', 'disposed'] })
      .notNull()
      .default('active'),
    status_changed_at: text('status_changed_at'),
    /** Set when archived: hidden from lists and reminders until brought back */
    archived_at: text('archived_at'),
    cover_document_id: text('cover_document_id'),
    source: text('source', {
      enum: ['scan', 'upload', 'share', 'email', 'manual', 'voice', 'web', 'whatsapp'],
    })
      .notNull()
      .default('manual'),
    notes: text('notes'),
    /** Who added it (set by the server) */
    created_by: text('created_by'),
    ...privateColumns,
    kept_private: keptPrivate(),
    /** The server says since this change that it isn't private; the person hasn't been asked yet */
    off_seq: integer('off_seq'),
    ...syncColumns,
  },
  (t) => [index('items_vault').on(t.vault_id)],
);

export const documents = sqliteTable(
  'documents',
  {
    id: text('id').primaryKey(),
    vault_id: text('vault_id').notNull(),
    item_id: text('item_id'),
    renewal_id: text('renewal_id'),
    kind: text('kind', {
      enum: ['invoice', 'warranty_card', 'manual', 'photo', 'policy', 'certificate', 'other'],
    })
      .notNull()
      .default('invoice'),
    file_key: text('file_key').notNull(),
    thumb_key: text('thumb_key'),
    mime_type: text('mime_type', {
      enum: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    }).notNull(),
    bytes: integer('bytes').notNull(),
    pages: integer('pages').notNull().default(1),
    sha256: text('sha256').notNull(),
    upload_state: text('upload_state', { enum: ['pending', 'uploaded', 'failed'] })
      .notNull()
      .default('pending'),
    ocr_text_key: text('ocr_text_key'),
    extracted: text('extracted', { mode: 'json' }).$type<Record<string, unknown>>(),
    extracted_by: text('extracted_by', { enum: ['device', 'ai', 'user'] }),
    source: text('source', {
      enum: ['scan', 'upload', 'share', 'email', 'manual', 'voice', 'web', 'whatsapp'],
    }).notNull(),
    e2e_encrypted: integer('e2e_encrypted', { mode: 'boolean' }).notNull().default(false),
    ...privateColumns,
    /** A private bill's encrypted file, as the server and the backup have it (this phone only) */
    cipher_sha256: text('cipher_sha256'),
    cipher_bytes: integer('cipher_bytes'),
    kept_private: keptPrivate(),
    ...syncColumns,
  },
  (t) => [index('documents_item').on(t.item_id)],
);

export const coverages = sqliteTable(
  'coverages',
  {
    id: text('id').primaryKey(),
    vault_id: text('vault_id').notNull(),
    item_id: text('item_id').notNull(),
    kind: text('kind', {
      enum: ['warranty', 'extended_warranty', 'part_warranty', 'return_window', 'amc', 'insurance'],
    }).notNull(),
    part_name: text('part_name'),
    provider: text('provider'),
    policy_no: text('policy_no'),
    starts_on: text('starts_on').notNull(),
    ends_on: text('ends_on').notNull(),
    terms_text: text('terms_text'),
    reminder_offsets: text('reminder_offsets', { mode: 'json' }).$type<number[]>(),
    remind_user_ids: text('remind_user_ids', { mode: 'json' }).$type<string[]>(),
    ...privateColumns,
    ...syncColumns,
  },
  (t) => [index('coverages_item').on(t.item_id), index('coverages_ends_on').on(t.ends_on)],
);

export const renewals = sqliteTable(
  'renewals',
  {
    id: text('id').primaryKey(),
    vault_id: text('vault_id').notNull(),
    item_id: text('item_id'),
    kind: text('kind', {
      enum: [
        'puc',
        'vehicle_insurance',
        'health_insurance',
        'servicing',
        'amc',
        'subscription',
        'id_document',
        'other',
      ],
    }).notNull(),
    title: text('title').notNull(),
    due_on: text('due_on').notNull(),
    repeat_unit: text('repeat_unit', { enum: ['day', 'month', 'year'] }),
    repeat_every: integer('repeat_every'),
    amount_paise: integer('amount_paise'),
    provider: text('provider'),
    reference_no: text('reference_no'),
    last_done_on: text('last_done_on'),
    reminder_offsets: text('reminder_offsets', { mode: 'json' }).$type<number[]>(),
    remind_user_ids: text('remind_user_ids', { mode: 'json' }).$type<string[]>(),
    notes: text('notes'),
    /** Past renewals, newest first: [{ done_on, due_on, amount_paise }] (02_DB_DESIGN.md 12.2) */
    history: text('history', { mode: 'json' })
      .$type<{ done_on: string; due_on: string; amount_paise: number | null }[]>()
      .notNull()
      .default(sql`'[]'`),
    ...privateColumns,
    ...syncColumns,
  },
  (t) => [index('renewals_due_on').on(t.due_on)],
);

export const service_events = sqliteTable('service_events', {
  id: text('id').primaryKey(),
  vault_id: text('vault_id').notNull(),
  item_id: text('item_id').notNull(),
  happened_on: text('happened_on').notNull(),
  summary: text('summary').notNull(),
  cost_paise: integer('cost_paise'),
  provider: text('provider'),
  note: text('note'),
  under_warranty: integer('under_warranty', { mode: 'boolean' }).notNull().default(false),
  document_id: text('document_id'),
  ...privateColumns,
  ...syncColumns,
});

export const claims = sqliteTable('claims', {
  id: text('id').primaryKey(),
  vault_id: text('vault_id').notNull(),
  item_id: text('item_id').notNull(),
  coverage_id: text('coverage_id'),
  status: text('status', {
    enum: ['open', 'technician_visited', 'resolved', 'rejected', 'cancelled'],
  })
    .notNull()
    .default('open'),
  fault_text: text('fault_text'),
  ticket_no: text('ticket_no'),
  kit_file_key: text('kit_file_key'),
  opened_on: text('opened_on').notNull(),
  closed_on: text('closed_on'),
  ...privateColumns,
  ...syncColumns,
});

export const claim_events = sqliteTable('claim_events', {
  id: text('id').primaryKey(),
  vault_id: text('vault_id').notNull(),
  claim_id: text('claim_id').notNull(),
  status: text('status', {
    enum: ['open', 'technician_visited', 'resolved', 'rejected', 'cancelled'],
  }).notNull(),
  channel: text('channel', { enum: ['call', 'whatsapp', 'email', 'pdf', 'in_person'] }),
  note: text('note'),
  ...privateColumns,
  ...syncColumns,
});

// Device-only tables -----------------------------------------------------------------------------

/**
 * Rows waiting to be pushed: one entry per row. The row itself is read from its table at push time.
 * `rev` goes up on every new local write, so a write made during a push is never lost.
 */
export const outbox = sqliteTable(
  'outbox',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    table_name: text('table_name').notNull(),
    row_id: text('row_id').notNull(),
    op: text('op', { enum: ['upsert', 'delete'] }).notNull(),
    /** server_seq the device last saw for this row (0 for a new row) */
    base_seq: integer('base_seq').notNull().default(0),
    /** The changed fields as they were before; null sends the whole row (src/sync/base.ts) */
    base: text('base', { mode: 'json' }).$type<Record<string, unknown>>(),
    rev: integer('rev').notNull().default(1),
    attempts: integer('attempts').notNull().default(0),
    created_at: text('created_at').notNull(),
  },
  (t) => [uniqueIndex('outbox_row').on(t.table_name, t.row_id)],
);

/** One row (id = 1) */
export const sync_state = sqliteTable('sync_state', {
  id: integer('id').primaryKey(),
  last_pull_seq: integer('last_pull_seq').notNull().default(0),
  last_push_at: text('last_push_at'),
  last_pull_at: text('last_pull_at'),
  schema_version: integer('schema_version').notNull(),
  /** Vaults joined since the last pull, still to be fetched in full */
  pending_vaults: text('pending_vaults', { mode: 'json' })
    .$type<string[]>()
    .notNull()
    .default(sql`'[]'`),
});

/** Changes the server didn't take (lost conflicts, rejections), kept 7 days to show and explain */
export const sync_issues = sqliteTable('sync_issues', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  table_name: text('table_name').notNull(),
  row_id: text('row_id').notNull(),
  kind: text('kind', { enum: ['server_won', 'rejected'] }).notNull(),
  code: text('code'),
  message: text('message'),
  /** The device's version that lost, so it can be recovered */
  local_row: text('local_row', { mode: 'json' }).$type<Record<string, unknown>>(),
  /** A refused change's `base`, for sending it again */
  base: text('base', { mode: 'json' }).$type<Record<string, unknown>>(),
  created_at: text('created_at').notNull(),
});

/** Files on this phone waiting to upload (Phase 1, files) */
export const local_files = sqliteTable('local_files', {
  document_id: text('document_id').primaryKey(),
  local_path: text('local_path').notNull(),
  upload_state: text('upload_state', { enum: ['pending', 'uploading', 'uploaded', 'failed'] })
    .notNull()
    .default('pending'),
  attempts: integer('attempts').notNull().default(0),
  updated_at: text('updated_at').notNull(),
});

/** Local notification ids, so reminders can be cancelled and rescheduled (MVP step 4) */
export const scheduled_notifications = sqliteTable('scheduled_notifications', {
  notification_id: text('notification_id').primaryKey(),
  source_table: text('source_table', { enum: ['coverages', 'renewals'] }).notNull(),
  source_id: text('source_id').notNull(),
  /** Days before the deadline; -1 for a snooze ("Remind tomorrow") */
  offset_days: integer('offset_days').notNull(),
  /** Local 'YYYY-MM-DDTHH:MM' */
  fire_at: text('fire_at').notNull(),
  /** Title and body it was scheduled with, so a renamed item gets its reminder rewritten */
  signature: text('signature').notNull().default(''),
});

// search_index (FTS5) and its triggers are in a hand-written migration: Drizzle has no FTS5 support.
