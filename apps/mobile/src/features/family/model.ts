// The family vault on this phone (FR-FAM-1 to 6; Design Doc 6.7): who is in it, what they may do and
// who is reminded. Changing the family itself is in server.ts.
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { coverages, items, profiles, vault_members, vaults } from '@/db/schema';
import { dataChanged } from '@/data/changes';
import type { Db } from '@/db/types';
import { saveRow } from '@/sync/local';

export type Role = (typeof vault_members.$inferSelect)['role'];
export const MAX_MEMBERS = 6;

export interface Member {
  id: string;
  name: string;
  role: Role;
  getsReminders: boolean;
  /** The member who looks after their settings */
  helper: { id: string; name: string } | null;
  simple: boolean;
  language: 'en' | 'hi';
}

export interface Family {
  id: string;
  name: string;
  me: Member;
  members: Member[];
  /** Owner or admin: invites people and changes roles */
  canManage: boolean;
}

/** The family vault this user is in, or null */
export function getFamily(db: Db, userId: string | null): Family | null {
  if (!userId) return null;
  const vault = db
    .select({ id: vaults.id, name: vaults.name })
    .from(vaults)
    .innerJoin(
      vault_members,
      and(
        eq(vault_members.vault_id, vaults.id),
        eq(vault_members.user_id, userId),
        isNull(vault_members.deleted_at),
      ),
    )
    .where(and(eq(vaults.kind, 'family'), isNull(vaults.deleted_at)))
    .get();
  if (!vault) return null;
  const rows = db
    .select({ m: vault_members, p: profiles })
    .from(vault_members)
    .leftJoin(profiles, eq(profiles.id, vault_members.user_id))
    .where(and(eq(vault_members.vault_id, vault.id), isNull(vault_members.deleted_at)))
    .orderBy(asc(vault_members.joined_at))
    .all();
  const names = new Map(rows.map((r) => [r.m.user_id, r.p?.display_name ?? '…']));
  const members = rows
    .map(({ m, p }): Member => ({
      id: m.user_id,
      name: names.get(m.user_id)!,
      role: m.role,
      getsReminders: m.gets_reminders,
      helper:
        m.managed_by && names.has(m.managed_by)
          ? { id: m.managed_by, name: names.get(m.managed_by)! }
          : null,
      simple: p?.ui_mode === 'simple',
      language: p?.language ?? 'en',
    }))
    .sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'));
  const me = members.find((m) => m.id === userId)!;
  return { ...vault, me, members, canManage: me.role === 'owner' || me.role === 'admin' };
}

/** A viewer can look at family things but not change them; everything else on the phone is editable */
export function canEditVault(db: Db, userId: string | null, vaultId: string): boolean {
  const family = getFamily(db, userId);
  return family?.id !== vaultId || family.me.role !== 'viewer';
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/**
 * 'Amit Garg' -> 'AG', 'श्रीमती गर्ग' -> 'श्री'. Hindi names give one whole letter, with its vowel sign and
 * joined letters: bare letters side by side can spell a word, and a rude one.
 */
export function initials(name: string): string {
  const words = name.split(/[\s._-]+/).filter((w) => /^\p{L}/u.test(w));
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  const letters = picked.map((w) =>
    /^\p{L}(?:\p{M}*\u094D\p{L})*\p{M}*/u.exec(w)![0].toUpperCase(),
  );
  return /^\p{Script=Latin}+$/u.test(letters.join('')) ? letters.join('') : (letters[0] ?? '');
}

// Reminders (FR-FAM-4) ------------------------------------------------------------------------------

type Reminded = { vault_id: string; remind_user_ids: string[] | null };

/** Who is reminded: the people picked for this thing, else every member who gets family reminders */
export const remindedIds = (family: Family, picked: string[] | null): string[] =>
  family.members.filter((m) => (picked ? picked.includes(m.id) : m.getsReminders)).map((m) => m.id);

/** Should this phone remind its user about a row? Always for their own things. */
export function remindsUser(db: Db, userId: string | null): (row: Reminded) => boolean {
  const family = getFamily(db, userId);
  return (row) =>
    !family ||
    row.vault_id !== family.id ||
    remindedIds(family, row.remind_user_ids).includes(family.me.id);
}

/** The choice to save: null when it is just everyone who gets family reminders anyway */
export function recipientsToSave(family: Family, ids: string[]): string[] | null {
  const usual = remindedIds(family, null);
  return usual.length === ids.length && usual.every((id) => ids.includes(id)) ? null : ids;
}

/** For an item: all its warranties. (Its renewals have their own choice.) */
export function setItemRecipients(db: Db, itemId: string, ids: string[] | null): void {
  const rows = db
    .select({ id: coverages.id })
    .from(coverages)
    .where(and(eq(coverages.item_id, itemId), isNull(coverages.deleted_at)))
    .all();
  for (const r of rows) saveRow(db, 'coverages', { id: r.id, remind_user_ids: ids });
  dataChanged();
}

export function setRenewalRecipients(db: Db, id: string, ids: string[] | null): void {
  saveRow(db, 'renewals', { id, remind_user_ids: ids });
  dataChanged();
}

// Shared things -------------------------------------------------------------------------------------

export function familyStats(db: Db, vaultId: string, today: string) {
  const live = and(eq(items.vault_id, vaultId), isNull(items.deleted_at));
  const count = (n: { n: number } | undefined) => n?.n ?? 0;
  const month = `${today.slice(0, 7)}-31`;
  return {
    items: count(
      db
        .select({ n: sql<number>`count(*)` })
        .from(items)
        .where(live)
        .get(),
    ),
    expiring: count(
      db
        .select({ n: sql<number>`count(distinct ${items.id})` })
        .from(items)
        .innerJoin(coverages, eq(coverages.item_id, items.id))
        .where(
          and(
            live,
            eq(items.status, 'active'),
            isNull(items.archived_at),
            isNull(coverages.deleted_at),
            sql`${coverages.ends_on} between ${today} and ${month}`,
          ),
        )
        .get(),
    ),
  };
}
