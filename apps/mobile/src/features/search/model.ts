// Offline search (FR-ORG-1; Designs/Search, Search - No results): items by name, brand, model,
// serial and store (FTS5 prefix search), documents by the words read from the bill, and renewals
// by title, provider and reference number. Everything runs on the phone's database. Extra-private
// things, and what belongs to them, are never found (Stitch "Item Detail - Extra private").
import { and, isNull, isNotNull } from 'drizzle-orm';
import { documents, items, renewals } from '@/db/schema';
import { searchItemIds } from '@/db/search';
import type { Db } from '@/db/types';
import { type ItemSummary, listItems } from '@/features/items/model';
import { listRenewals, type RenewalNow } from '@/features/renewals/model';

export interface DocumentHit {
  id: string;
  itemId: string | null;
  renewalId: string | null;
  kind: string;
  store: string | null;
  /** The word as written on the bill ("SAMSUNG") */
  word: string;
}

export interface SearchResults {
  items: ItemSummary[];
  documents: DocumentHit[];
  renewals: RenewalNow[];
}

const norm = (s: string) => s.normalize('NFC').toLowerCase();
const words = (q: string) => norm(q).split(/\s+/).filter(Boolean);
const hasAll = (text: string, ws: readonly string[]) => {
  const t = norm(text);
  return ws.every((w) => t.includes(w));
};

/** Items whose fields contain every word (used where FTS5 isn't available: the web preview) */
function itemsByLike(list: readonly ItemSummary[], ws: readonly string[]) {
  return list.filter((i) =>
    hasAll([i.name, i.brand, i.model, i.serial_no, i.store_name].filter(Boolean).join(' '), ws),
  );
}

export function search(db: Db, query: string, today: string): SearchResults {
  const ws = words(query);
  if (!ws.length) return { items: [], documents: [], renewals: [] };
  const hidden = new Set(
    db
      .select({ id: items.id })
      .from(items)
      .where(isNotNull(items.sealed))
      .all()
      .map((i) => i.id),
  );
  const privateRenewals = new Set(
    db
      .select({ id: renewals.id, item: renewals.item_id })
      .from(renewals)
      .all()
      .filter((r) => r.item && hidden.has(r.item))
      .map((r) => r.id),
  );
  const all = listItems(db, today).filter((i) => !hidden.has(i.id));
  const byId = new Map(all.map((i) => [i.id, i]));

  let itemHits: ItemSummary[];
  try {
    itemHits = searchItemIds(db, query)
      .map((id) => byId.get(id))
      .filter((i): i is ItemSummary => !!i);
  } catch {
    itemHits = itemsByLike(all, ws);
  }

  const docs = db
    .select({
      id: documents.id,
      item_id: documents.item_id,
      renewal_id: documents.renewal_id,
      kind: documents.kind,
      extracted: documents.extracted,
    })
    .from(documents)
    .where(and(isNull(documents.deleted_at)))
    .all();
  const docHits: DocumentHit[] = [];
  for (const d of docs) {
    const text = typeof d.extracted?.text === 'string' ? d.extracted.text : '';
    if (!text || !hasAll(text, ws)) continue;
    if ((d.item_id && hidden.has(d.item_id)) || (d.renewal_id && privateRenewals.has(d.renewal_id)))
      continue;
    const first = ws[0]!;
    const at = norm(text).indexOf(first);
    const item = d.item_id ? byId.get(d.item_id) : undefined;
    docHits.push({
      id: d.id,
      itemId: d.item_id,
      renewalId: d.renewal_id,
      kind: d.kind,
      store:
        item?.store_name ?? (typeof d.extracted?.store === 'string' ? d.extracted.store : null),
      word: text.slice(at, at + first.length),
    });
  }

  const renewalHits = listRenewals(db, today).filter(
    (r) =>
      !privateRenewals.has(r.id) &&
      hasAll([r.title, r.provider, r.reference_no, r.itemName].filter(Boolean).join(' '), ws),
  );

  return { items: itemHits, documents: docHits, renewals: renewalHits };
}

/** Splits text around the first match of each query word, for highlighting */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const ws = words(query);
  if (!ws.length) return [{ text, hit: false }];
  const lower = norm(text);
  const marks: [number, number][] = [];
  for (const w of ws) {
    // Prefix match at a word start, as FTS5 does
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'u');
    const m = re.exec(lower);
    if (m) marks.push([m.index + m[1]!.length, m.index + m[1]!.length + w.length]);
  }
  marks.sort((a, b) => a[0] - b[0]);
  const out: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (const [s, e] of marks) {
    if (s < at) continue;
    if (s > at) out.push({ text: text.slice(at, s), hit: false });
    out.push({ text: text.slice(s, e), hit: true });
    at = e;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}
