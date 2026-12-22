// Extra-private things in sync: which columns are private, how a row is sealed on its way to the server
// and opened on its way back (03_API_DESIGN.md section 14). The server keeps the same placeholders
// (20261221120000_extra_private.sql), so what the phone sends and what it gets back agree.
//
// A thing is private when its item's `sealed` is set ('pending' until the server has the first sealed
// copy). Everything that belongs to it (coverages, bills, service records, claims and their events,
// renewals) is private with it. No app imports: the sync engine and the local-stack tests use this.
import { openRow, type RandomBytes, sealRow } from './crypto';

type Row = Record<string, unknown>;

export const sealedTables = [
  'items',
  'coverages',
  'documents',
  'service_events',
  'claims',
  'claim_events',
  'renewals',
] as const;
export type SealedTable = (typeof sealedTables)[number];
export const isSealedTable = (t: string): t is SealedTable =>
  (sealedTables as readonly string[]).includes(t);

/** The columns only the person's phones can read */
export const PRIVATE_COLUMNS: Record<SealedTable, readonly string[]> = {
  items: [
    'name',
    'room',
    'brand',
    'model',
    'serial_no',
    'purchase_date',
    'delivery_date',
    'price_paise',
    'store_name',
    'store_gstin',
    'order_ref',
    'notes',
  ],
  coverages: ['part_name', 'provider', 'policy_no', 'terms_text'],
  // The size and fingerprint are the readable file's here, the encrypted file's on the server
  documents: ['sha256', 'bytes', 'extracted', 'extracted_by'],
  service_events: ['summary', 'provider', 'note', 'cost_paise'],
  claims: ['fault_text', 'ticket_no'],
  claim_events: ['note'],
  // history: past renewals with what was paid
  renewals: ['title', 'provider', 'reference_no', 'notes', 'amount_paise', 'history'],
};

/** Only on this phone: never sent */
const DEVICE_ONLY = ['locked', 'cipher_sha256', 'cipher_bytes'];

export const PLACEHOLDER = 'Extra private';

/** What the server keeps in a private column (the same as guard_sealed) */
function placeholder(table: SealedTable, column: string, row: Row): unknown {
  if (table === 'documents') {
    if (column === 'sha256') return row.cipher_sha256 ?? null;
    if (column === 'bytes') return row.cipher_bytes ?? null;
  }
  if (table === 'renewals' && column === 'history') return [];
  if (
    (table === 'items' && column === 'name') ||
    (table === 'service_events' && column === 'summary') ||
    (table === 'renewals' && column === 'title') ||
    (table === 'coverages' && column === 'part_name' && row.kind === 'part_warranty')
  )
    return PLACEHOLDER;
  return null;
}

export interface RowCodec {
  /**
   * The row and its base as the server should get them. 'wait' when it can't be sent yet (a private
   * bill whose encrypted file isn't worked out yet): it stays in the outbox.
   */
  seal(table: string, row: Row, base: Row | null): { row: Row; base: Row | null } | 'wait';
  /** A row from the server, opened when it is sealed and this phone has the key */
  open(table: string, row: Row): Row;
}

export function createRowCodec(options: {
  /** The account key, when this phone has it */
  key: () => Uint8Array | null;
  random: RandomBytes;
  /** Is the item behind this row private here? */
  isPrivate: (table: SealedTable, row: Row) => boolean;
}): RowCodec {
  const { key, random, isPrivate } = options;

  function seal(table: string, row: Row, base: Row | null) {
    if (!isSealedTable(table)) return { row, base };
    const out: Row = { ...row };
    const was: Row | null = base && { ...base };
    for (const c of DEVICE_ONLY) {
      delete out[c];
      if (was) delete was[c];
    }
    // What the server has now: the base's value when this phone changed it, else the row's
    const serverSealed = (was && 'sealed' in was ? was.sealed : row.sealed) as string | null;
    const hasSealed = typeof serverSealed === 'string' && serverSealed !== 'pending';
    const cols = PRIVATE_COLUMNS[table];

    if (isPrivate(table, row)) {
      // Changed here: private columns in the base (a whole row, with no base, is all of them)
      const privateChange = !was || cols.some((c) => c in was);
      if (row.locked) {
        // Its words arrived locked. A change to them made before this phone heard the thing was
        // private waits for the key (openLockedWith keeps it); other changes go as they are.
        return was && privateChange ? 'wait' : { row: out, base: was };
      }
      if (was && hasSealed && !('sealed' in was) && !privateChange) {
        // Only readable columns changed (sold, archived, a date): send the server's sealed copy back
        // untouched and leave it out of the base, so another phone's newer private edits stay
        out.sealed = serverSealed;
        for (const c of cols) out[c] = placeholder(table, c, row);
        return { row: out, base: was };
      }
      const k = key();
      if (!k) return 'wait';
      if (table === 'documents' && !row.cipher_sha256) return 'wait';
      const fields: Row = {};
      for (const c of cols) fields[c] = row[c] ?? null;
      out.sealed = sealRow(k, table, String(row.id), fields, random);
      for (const c of cols) out[c] = placeholder(table, c, row);
      if (was) {
        for (const c of cols) delete was[c];
        was.sealed = hasSealed ? serverSealed : null;
        if (table === 'documents' && !hasSealed) {
          // Becoming private: the server has the readable file's size and fingerprint
          was.sha256 = row.sha256;
          was.bytes = row.bytes;
        }
      }
      return { row: out, base: was };
    }

    out.sealed = null;
    if (hasSealed && was) {
      // No longer private: the server has the placeholders, and takes the words back
      was.sealed = serverSealed;
      for (const c of cols) was[c] = placeholder(table, c, row);
    }
    return { row: out, base: was };
  }

  function open(table: string, row: Row): Row {
    if (!isSealedTable(table)) return row;
    const cipher =
      table === 'documents' ? { cipher_sha256: row.sha256, cipher_bytes: row.bytes } : {};
    if (typeof row.sealed !== 'string') {
      return {
        ...row,
        locked: 0,
        ...(table === 'documents' && { cipher_sha256: null, cipher_bytes: null }),
      };
    }
    const k = key();
    const fields = k ? openRow(k, table, String(row.id), row.sealed) : null;
    if (!fields) return { ...row, ...cipher, locked: 1 };
    const out: Row = { ...row, ...cipher, locked: 0 };
    for (const c of PRIVATE_COLUMNS[table]) if (c in fields) out[c] = fields[c];
    return out;
  }

  return { seal, open };
}

/** Items first, so the server knows a thing is private (or no longer) before what belongs to it */
export function itemsFirst<T extends { table: string }>(changes: T[]): T[] {
  return [
    ...changes.filter((c) => c.table === 'items'),
    ...changes.filter((c) => c.table !== 'items'),
  ];
}
