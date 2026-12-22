// Extra-private things in sync: which columns are private, how a row is sealed on its way to the server
// and opened on its way back (03_API_DESIGN.md section 14). The server keeps the same placeholders
// (20261221120000_extra_private.sql), so what the phone sends and what it gets back agree.
//
// A thing is private when its item's `sealed` is set ('pending' until the server has the first sealed
// copy). Everything that belongs to it (coverages, bills, service records, claims and their events,
// renewals) is private with it.
//
// The server isn't believed about privacy, only about what it can't make up:
// - It can't say a thing stopped being private: the thing waits (`off_seq`) until the person has
//   answered on this phone, and nothing readable leaves the phone meanwhile (take, seal).
// - A sealed copy holds what the row belongs to and a count ('$'), so it can't be moved to another
//   thing, and a copy older than one this phone has seen isn't taken. A new phone has seen none, so
//   there the server could still bring an old copy (03_API_DESIGN.md section 14).
// No app imports: the sync engine and the local-stack tests use this.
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
const DEVICE_ONLY = [
  'locked',
  'cipher_sha256',
  'cipher_bytes',
  'seal_n',
  'kept_private',
  'off_seq',
] as const;
/** Kept by the phone or the server about the lock itself: never "changed here" (sync/engine.ts) */
export const LOCK_COLUMNS: ReadonlySet<string> = new Set(['sealed', ...DEVICE_ONLY]);

/** What a row belongs to: inside its sealed copy too, as the server can't be trusted to say */
export const PARENTS: Record<SealedTable, readonly string[]> = {
  items: [],
  coverages: ['item_id'],
  documents: ['item_id', 'renewal_id'],
  service_events: ['item_id'],
  claims: ['item_id'],
  claim_events: ['claim_id'],
  renewals: ['item_id'],
};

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

/** 'held': the server says it is no longer private, and the person hasn't answered yet */
export type Privacy = 'open' | 'private' | 'held';

/** What to store of a row from the server. `kept`: this phone's own copy stays (its words, at least) */
export interface Taken {
  row: Row;
  kept: boolean;
}

export interface RowCodec {
  /**
   * The row and its base as the server should get them. 'wait' when it can't be sent yet (a private
   * bill whose encrypted file isn't worked out yet, or a thing the person must be asked about): it
   * stays in the outbox.
   */
  seal(table: string, row: Row, base: Row | null): { row: Row; base: Row | null } | 'wait';
  /** A row from the server, opened when it is sealed and this phone has the key */
  open(table: string, row: Row): Row;
  /** The same, checked against this phone's own copy of the row: see the top of this file */
  take(table: string, row: Row, local: Row | undefined): Taken;
}

/** Inside a sealed copy, beside the words: what the row belongs to, and its count */
const INSIDE = '$';

export function createRowCodec(options: {
  /** The account key, when this phone has it */
  key: () => Uint8Array | null;
  random: RandomBytes;
  /** This phone's row: is it, or the thing it belongs to, private here? */
  privacy: (table: SealedTable, row: Row) => Privacy;
  /** For the counts (tests) */
  now?: () => number;
}): RowCodec {
  const { key, random, privacy } = options;
  const now = options.now ?? Date.now;
  const seen = (row: Row | undefined) => Number(row?.seal_n ?? 0);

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

    const state = privacy(table, row);
    if (state === 'held' && !row.deleted_at) return 'wait';
    if (state !== 'open') {
      // Changed here: private columns, or what it belongs to, in the base (a whole row, with no base,
      // is all of them)
      const privateChange = !was || [...cols, ...PARENTS[table]].some((c) => c in was);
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
      const inside: Row = { n: Math.max(seen(row) + 1, now()) };
      for (const c of PARENTS[table]) inside[c] = row[c] ?? null;
      fields[INSIDE] = inside;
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

  /** The words in a sealed row and its count; null when it isn't what this phone may take */
  function unseal(table: SealedTable, row: Row, newest: number): { words: Row; n: number } | null {
    const k = key();
    const words = k ? openRow(k, table, String(row.id), String(row.sealed)) : null;
    if (!words) return null;
    const inside = words[INSIDE] as Row | undefined;
    delete words[INSIDE];
    // Sealed before copies had a count: fine until this phone has seen one with a count
    if (!inside) return newest === 0 ? { words, n: 0 } : null;
    const n = Number(inside.n);
    if (!(n >= newest)) return null;
    if (PARENTS[table].some((c) => (inside[c] ?? null) !== (row[c] ?? null))) return null;
    return { words, n };
  }

  function open(table: string, row: Row): Row {
    if (!isSealedTable(table)) return row;
    if (typeof row.sealed !== 'string') {
      return {
        ...row,
        locked: 0,
        seal_n: 0,
        ...(table === 'documents' && { cipher_sha256: null, cipher_bytes: null }),
      };
    }
    const out: Row = {
      ...row,
      ...(table === 'documents' && { cipher_sha256: row.sha256, cipher_bytes: row.bytes }),
      ...((table === 'items' || table === 'documents') && { kept_private: 1 }),
      ...(table === 'items' && { off_seq: null }),
    };
    const got = unseal(table, row, seen(row));
    if (!got) return { ...out, locked: 1 };
    out.locked = 0;
    out.seal_n = got.n;
    for (const c of PRIVATE_COLUMNS[table]) if (c in got.words) out[c] = got.words[c];
    return out;
  }

  function take(table: string, row: Row, local: Row | undefined): Taken {
    if (!isSealedTable(table) || !local) return { row: open(table, row), kept: false };
    const readable = typeof row.sealed !== 'string';
    const opened = open(table, readable ? row : { ...row, seal_n: seen(local) });
    if (row.deleted_at) {
      // Nothing of a deleted row is sent any more: only the words this phone has stay as they are
      if (opened.locked && !local.locked)
        for (const c of PRIVATE_COLUMNS[table]) opened[c] = local[c];
      return { row: opened, kept: false };
    }
    if (!readable) {
      // One this phone can't open although it has the key (moved, old or damaged) doesn't replace words
      if (!opened.locked || local.locked || !key()) return { row: opened, kept: false };
      return { row: { ...local, ...keptMark(table) }, kept: true };
    }
    // Readable now, and private here. Words this phone sent itself ('pending') can come back so.
    if (local.sealed && local.sealed !== 'pending') {
      if (table === 'items') {
        const since = Math.min(Number(local.off_seq ?? Infinity), Number(row.server_seq ?? 0));
        return { row: { ...local, off_seq: since }, kept: true };
      }
      // A renewal may have been taken off the thing on another phone. The words come from the server,
      // so nothing is given away; its bills keep their own mark, and their files stay here.
      const moved = table === 'renewals' && (local.item_id ?? null) !== (row.item_id ?? null);
      if (!moved && privacy(table, { ...local, sealed: null, kept_private: 0 }) !== 'open')
        return { row: local, kept: true };
    }
    // The encrypted file worked out here is still right for the same readable file
    if (table === 'documents' && local.sha256 === row.sha256) {
      opened.cipher_sha256 = local.cipher_sha256;
      opened.cipher_bytes = local.cipher_bytes;
    }
    // And it stays a private bill, whatever thing the server puts it with (backup/model.ts)
    if (table === 'documents' && privacy(table, local) !== 'open') opened.kept_private = 1;
    return { row: opened, kept: false };
  }

  const keptMark = (table: SealedTable): Row =>
    table === 'items' || table === 'documents' ? { kept_private: 1 } : {};

  return { seal, open, take };
}

/** Items first, so the server knows a thing is private (or no longer) before what belongs to it */
export function itemsFirst<T extends { table: string }>(changes: T[]): T[] {
  return [
    ...changes.filter((c) => c.table === 'items'),
    ...changes.filter((c) => c.table !== 'items'),
  ];
}
