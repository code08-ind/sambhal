// A stand-in for sync-push and sync-pull (Jest): rows in memory, with the server's rules that
// extra-private things depend on (supabase/migrations: guard_sealed, sync_push). The real ones are
// tested by the pgTAP files and the *.integration tests.
import { PRIVATE_COLUMNS, type SealedTable } from '@/features/private/rows';
import type { PullResult, PushResult, SyncApi } from '@/sync/api';

type Row = Record<string, unknown>;

export function syncServer() {
  const tables = new Map<string, Map<string, Row>>();
  let seq = 0;
  const table = (t: string) => tables.get(t) ?? tables.set(t, new Map()).get(t)!;
  const get = (t: string, id: string) => table(t).get(id);
  /** Everything any phone sent, as it came */
  const sent: { table: string; row: Row }[] = [];

  function put(t: string, row: Row): Row {
    const next = { ...get(t, String(row.id)), ...row, server_seq: ++seq };
    table(t).set(String(row.id), next);
    return next;
  }

  const itemOf = (t: string, row: Row): Row | undefined => {
    const item = (id: unknown) => (id ? get('items', String(id)) : undefined);
    if (t === 'claim_events') return item(get('claims', String(row.claim_id))?.item_id);
    if (t === 'documents' && !row.item_id && row.renewal_id)
      return item(get('renewals', String(row.renewal_id))?.item_id);
    return item(row.item_id);
  };

  function push(body: Parameters<SyncApi['push']>[0]): PushResult {
    const out: PushResult = { applied: [], conflicts: [], rejected: [] };
    for (const c of body.changes) {
      const { table: t } = c;
      const row = c.row as Row;
      const id = String(row.id);
      sent.push({ table: t, row });
      const cur = get(t, id);
      const base = (c.base ?? null) as Row | null;
      if (c.op === 'delete') {
        if (cur) put(t, { id, deleted_at: 'now' });
        out.applied.push({ table: t, id, server_seq: seq });
        continue;
      }
      const mine = (row.sealed ?? null) as string | null;
      const theirs = (cur?.sealed ?? null) as string | null;
      if (cur && 'sealed' in row && mine !== theirs) {
        const newer = Number(cur.server_seq) > c.base_seq;
        const was = base && 'sealed' in base ? (base.sealed ?? null) : undefined;
        const stale = !base
          ? newer
          : was === undefined || was === mine
            ? false
            : was !== theirs || ((!mine || !theirs) && newer);
        if (stale) {
          out.rejected.push({ table: t, id, code: 'stale_sealed', server_row: cur });
          continue;
        }
      }
      // Fields the phone changed; all of them for a new row or one without a base. In a row being
      // sealed the server blanks the words itself; the phone sends the same placeholders.
      const sealing = mine !== null && mine !== theirs && (!base || 'sealed' in base);
      const words = sealing ? ['sealed', ...PRIVATE_COLUMNS[t as SealedTable]] : [];
      const next = !cur || !base ? row : pick(row, [...Object.keys(base), ...words]);
      const after: Row = { ...cur, ...next };
      if (t !== 'items' && !after.sealed && itemOf(t, after)?.sealed) {
        out.rejected.push({
          table: t,
          id,
          code: 'must_be_sealed',
          ...(cur && { server_row: cur }),
        });
        continue;
      }
      // Another file under the bill (the encrypted one, or the readable one again): to be sent
      if (t === 'documents' && cur && after.sha256 !== cur.sha256) next.upload_state = 'pending';
      const stored = put(t, next);
      out.applied.push({
        table: t,
        id,
        server_seq: Number(stored.server_seq),
        ...(cur && base && { server_row: stored }),
      });
    }
    return out;
  }

  const api: SyncApi = {
    push: async (body) => push(body),
    pull: async ({ since }) => {
      const rows: PullResult['rows'] = {};
      for (const [t, all] of tables) {
        const newer = [...all.values()]
          .filter((r) => Number(r.server_seq) > since)
          .sort((a, b) => Number(a.server_seq) - Number(b.server_seq));
        if (newer.length) rows[t] = newer;
      }
      return {
        rows,
        next_since: seq,
        has_more: false,
        removed_vaults: [],
        joined_vaults: [],
        server_time: '',
      };
    },
  };
  return { api, get, put, sent, seq: () => seq };
}

const pick = (row: Row, keys: string[]): Row =>
  Object.fromEntries(['id', ...keys].filter((k) => k in row).map((k) => [k, row[k]]));
