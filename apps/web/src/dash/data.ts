// What the dashboard reads and writes. Reads are plain table reads under row-level security; writes
// go through sync_push, the function the phones use, so roles, the free plan's limit and edits made
// on two devices work the same way (03_API_DESIGN.md section 12).
import {
  FREE,
  asCategory,
  coverageNow,
  type ItemCategory,
  leadCoverage,
  type RepeatUnit,
  sortCoverages,
  type WarrantyDefault,
  type WithStatus,
} from '@sambhal/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { site } from '@/site';
import { DRAFT, forgetName, SESSION_KEY } from './keys';
import type { text } from '@/text';

let made: SupabaseClient | null = null;

/**
 * Kept in sessionStorage: a reload stays logged in, closing the tab logs out (people open this on
 * shared computers). Null when the build has no Supabase project.
 */
export function client(): SupabaseClient | null {
  if (!site.supabaseUrl || !site.supabaseKey) return null;
  made ??= createClient(site.supabaseUrl, site.supabaseKey, {
    auth: {
      storage: typeof window === 'undefined' ? undefined : window.sessionStorage,
      persistSession: typeof window !== 'undefined',
      storageKey: SESSION_KEY,
      detectSessionInUrl: false,
    },
  });
  return made;
}

/** Only this browser: the phone stays signed in */
export async function logOut(): Promise<void> {
  window.sessionStorage.removeItem(DRAFT);
  forgetName();
  await client()?.auth.signOut({ scope: 'local' });
}

export interface ItemRow {
  id: string;
  vault_id: string;
  name: string;
  category: string;
  room: string | null;
  brand: string | null;
  model: string | null;
  serial_no: string | null;
  purchase_date: string | null;
  delivery_date: string | null;
  price_paise: number | null;
  store_name: string | null;
  store_gstin: string | null;
  status: string;
  archived_at: string | null;
  created_at: string;
  /** The document that is its photo */
  cover_document_id: string | null;
}
interface CoverageRow {
  id: string;
  item_id: string;
  kind: string;
  part_name: string | null;
  starts_on: string;
  ends_on: string;
  provider: string | null;
  policy_no: string | null;
}
export interface RenewalRow {
  id: string;
  item_id: string | null;
  kind: string;
  title: string;
  due_on: string;
  repeat_unit: RepeatUnit | null;
  repeat_every: number | null;
  amount_paise: number | null;
  provider: string | null;
  reference_no: string | null;
  last_done_on: string | null;
}
export interface MemberRow {
  vault_id: string;
  user_id: string;
  role: Role;
  gets_reminders: boolean;
  managed_by: string | null;
  joined_at: string;
}
export type Role = 'owner' | 'admin' | 'member' | 'viewer';
export interface DocumentRow {
  id: string;
  item_id: string | null;
  kind: string;
  mime_type: string;
  upload_state: string;
}
export interface ServiceRow {
  id: string;
  item_id: string;
  happened_on: string;
  summary: string;
  cost_paise: number | null;
  provider: string | null;
  note: string | null;
  under_warranty: boolean;
}
export interface Vault {
  id: string;
  kind: 'personal' | 'family';
  name: string;
  canEdit: boolean;
}
export interface Data {
  name: string;
  /** Things counted against the plan's limit: in vaults this person owns */
  backedUp: number;
  /** Everyone in a vault with this person, by id */
  people: Map<string, { name: string; simple: boolean }>;
  members: MemberRow[];
  renewals: RenewalRow[];
  vaults: Vault[];
  items: ItemRow[];
  coverages: CoverageRow[];
  documents: DocumentRow[];
  services: ServiceRow[];
  /** Usual warranty periods, to suggest one (FR-ITEM-4) */
  defaults: WarrantyDefault[];
}

const PAGE = 1000; // the server's max_rows

async function all<T>(db: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await db
      .from(table)
      .select(columns)
      .is('deleted_at', null)
      .order('id')
      .range(out.length, out.length + PAGE - 1);
    if (error) throw new Error(`Could not read ${table}: ${error.code}`);
    out.push(...(data as T[]));
    if (data.length < PAGE) return out;
  }
}

export async function load(db: SupabaseClient, userId: string): Promise<Data> {
  const [profiles, vaults, members, items, coverages, documents, services, renewals, defaults] =
    await Promise.all([
      // Their own, and those of people they share a vault with
      db.from('profiles').select('id, display_name, ui_mode'),
      all<Omit<Vault, 'canEdit'>>(db, 'vaults', 'id, kind, name'),
      db
        .from('vault_members')
        .select('vault_id, user_id, role, gets_reminders, managed_by, joined_at')
        .is('deleted_at', null)
        .order('joined_at'),
      all<ItemRow & { sealed: string | null }>(
        db,
        'items',
        'id, vault_id, name, category, room, brand, model, serial_no, purchase_date, delivery_date, price_paise, store_name, store_gstin, status, archived_at, created_at, cover_document_id, sealed',
      ),
      all<CoverageRow>(
        db,
        'coverages',
        'id, item_id, kind, part_name, starts_on, ends_on, provider, policy_no',
      ),
      all<DocumentRow>(db, 'documents', 'id, item_id, kind, mime_type, upload_state'),
      all<ServiceRow>(
        db,
        'service_events',
        'id, item_id, happened_on, summary, cost_paise, provider, note, under_warranty',
      ),
      all<RenewalRow & { sealed: string | null }>(
        db,
        'renewals',
        'id, item_id, kind, title, due_on, repeat_unit, repeat_every, amount_paise, provider, reference_no, last_done_on, sealed',
      ),
      db.from('warranty_defaults').select('category, brand, part_name, months'),
    ]);
  if (profiles.error || members.error) throw new Error('Could not read the profile');
  const people = new Map(
    profiles.data.map((p) => [
      p.id as string,
      { name: p.display_name as string, simple: p.ui_mode === 'simple' },
    ]),
  );
  const everyone = members.data as MemberRow[];
  const role = new Map(
    everyone.filter((m) => m.user_id === userId).map((m) => [m.vault_id, m.role]),
  );
  const locked = new Set(items.filter((i) => i.sealed !== null).map((i) => i.id));
  return {
    name: people.get(userId)?.name ?? '',
    backedUp: items.filter((i) => role.get(i.vault_id) === 'owner').length,
    people,
    members: everyone,
    renewals: renewals
      .filter((r) => r.sealed === null && !(r.item_id && locked.has(r.item_id)))
      .map(({ sealed: _sealed, ...r }) => r),
    vaults: vaults
      .map((v) => ({ ...v, canEdit: ['owner', 'admin', 'member'].includes(role.get(v.id) ?? '') }))
      .sort((a, b) => b.kind.localeCompare(a.kind)), // personal first
    // Extra-private things are locked on the person's phones: not on the web at all (their coverages,
    // bills and service records go with them, as they are grouped by item)
    items: items.filter((i) => i.sealed === null).map(({ sealed: _sealed, ...i }) => i),
    coverages,
    documents,
    services,
    defaults: (defaults.data ?? []) as WarrantyDefault[], // only a suggestion: fine without
  };
}

/**
 * Has somebody on the free plan used up their claim kits? Counted like the app does (features/plans/tries.ts):
 * claims in their own vaults with a kit sent. One made here isn't recorded, so it doesn't count.
 */
export async function kitsUsedUp(db: SupabaseClient, userId: string): Promise<boolean> {
  const own = await db.from('vaults').select('id').eq('owner_id', userId);
  if (own.error) return false;
  const { data, error } = await db
    .from('claim_events')
    .select('claim_id')
    .in('channel', ['pdf', 'whatsapp', 'email'])
    .neq('status', 'rejected')
    .in(
      'vault_id',
      own.data.map((v) => v.id as string),
    );
  return !error && new Set(data.map((e) => e.claim_id as string)).size >= FREE.kits;
}

// For the screens ---------------------------------------------------------------------------------

/** A new one in the form has no insurer or policy number yet */
export type Coverage = WithStatus<
  Omit<CoverageRow, 'provider' | 'policy_no'> & Partial<Pick<CoverageRow, 'provider' | 'policy_no'>>
>;
export interface Item extends Omit<ItemRow, 'category'> {
  category: ItemCategory;
  coverages: Coverage[];
  lead: Coverage | null;
  documents: DocumentRow[];
  /** Newest first */
  services: ServiceRow[];
  shared: boolean;
  canEdit: boolean;
  /** Sold, given away, disposed or archived */
  inactive: boolean;
}

function group<T extends { item_id: string | null }>(rows: readonly T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    if (!r.item_id) continue;
    const list = out.get(r.item_id);
    if (list) list.push(r);
    else out.set(r.item_id, [r]);
  }
  return out;
}

export function toItems(data: Data, today: string): Item[] {
  const coverages = group(data.coverages);
  const documents = group(data.documents);
  const services = group(data.services);
  const vaults = new Map(data.vaults.map((v) => [v.id, v]));
  return data.items.map((i) => {
    const list = sortCoverages((coverages.get(i.id) ?? []).map((c) => coverageNow(c, today)));
    const vault = vaults.get(i.vault_id);
    return {
      ...i,
      category: asCategory(i.category),
      coverages: list,
      lead: leadCoverage(list),
      documents: documents.get(i.id) ?? [],
      services: (services.get(i.id) ?? []).sort((a, b) =>
        b.happened_on.localeCompare(a.happened_on),
      ),
      shared: vault?.kind === 'family',
      canEdit: vault?.canEdit ?? false,
      inactive: i.status !== 'active' || i.archived_at !== null,
    };
  });
}

/** Every word typed must be somewhere in the item */
export function matches(item: Item, query: string): boolean {
  const hay = [item.name, item.brand, item.model, item.serial_no, item.store_name, item.room]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w));
}

// Writing -----------------------------------------------------------------------------------------

export type SaveProblem = keyof (typeof text)['en']['dash']['saveErrors'];
export interface Change {
  table: 'items' | 'coverages' | 'profiles';
  /** For an existing row, only the fields that changed: the rest keep what another device wrote */
  row: { id: string } & Record<string, unknown>;
}
interface PushAnswer {
  conflicts: unknown[];
  rejected: { code: string }[];
}

/** Null when everything was saved. Safe to send again with the same ids. */
export async function push(db: SupabaseClient, changes: Change[]): Promise<SaveProblem | null> {
  if (!navigator.onLine) return 'failed'; // at once, not after the browser gives up
  const { data, error } = await db.rpc('sync_push', {
    // No updated_at: the server's clock decides, since this computer's may be wrong
    changes: changes.map((c) => ({ ...c, op: 'upsert', base_seq: 0 })),
  });
  if (error) return 'failed';
  const { conflicts, rejected } = data as PushAnswer;
  // With the server's clock, the only edit that can lose is one to a deleted row
  if (conflicts.length) return 'deleted';
  const code = rejected[0]?.code; // later ones follow from the first
  if (!code) return null;
  return code === 'plan_required' ? 'limit' : code === 'forbidden' ? 'forbidden' : 'failed';
}
