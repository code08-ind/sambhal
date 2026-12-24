// Changes to the family vault: the server's functions (supabase/migrations/*_family.sql) decide, and
// the result comes back with the next sync. So these need a connection.
import { track } from '@/lib/track';
import { eq } from 'drizzle-orm';
import { items, renewals } from '@/db/schema';
import type { Db } from '@/db/types';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { unbackedItems } from '@/sync/requeue';
import { syncNow, useSyncStatus } from '@/sync/runner';
import type { Role } from './model';

// The server -----------------------------------------------------------------------------------------

const reasons = [
  'already_in_family',
  'bad_name',
  'bad_phone',
  'duplicate_file',
  'family_plan',
  'family_plan_owner',
  'forbidden',
  'invite_expired',
  'invite_not_found',
  'invite_used',
  'not_simple',
  'owner_must_transfer',
  'plan_required',
  'too_many_invites',
  'vault_full',
] as const;
/** Why the server said no ('offline': couldn't ask). Each has words in `family.error.*`. */
export type Reason = (typeof reasons)[number] | 'not_backed_up' | 'offline' | 'failed';
export type Result<T> = { ok: true; data: T } | { ok: false; reason: Reason };

export async function ask<T>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    if (!error.code) return { ok: false, reason: 'offline' };
    const known = reasons.find((r) => error.code === 'P0001' && r === error.message);
    return { ok: false, reason: known ?? 'failed' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

/** A sync that starts now: one already running may have asked the server before the change */
async function freshSync(): Promise<void> {
  if (useSyncStatus.getState().running) await syncNow();
  await syncNow();
}

/** Asks, then brings the result to the phone */
async function change<T = null>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  const res = await ask<T>(fn, args);
  if (res.ok) await freshSync();
  return res;
}

export const createFamily = (name: string) => change<string>('vault_create', { name });
export const renameFamily = (v: string, name: string) => change('vault_rename', { v, name });
export const leaveFamily = (v: string) => change('vault_leave', { v });
export const removeMember = (v: string, member: string) =>
  change('vault_member_remove', { v, member });
export const updateMember = (
  v: string,
  member: string,
  set: { new_role?: Role; reminders?: boolean; helped?: boolean },
) => change('vault_member_update', { v, member, ...set });
export const setHelpedSettings = (
  v: string,
  member: string,
  set: { new_language?: 'en' | 'hi'; new_mode?: 'standard' | 'simple' },
) => change('helped_settings', { v, member, ...set });

/** Moves an item or a renewal on its own, after backing up everything waiting on this phone */
export async function moveToVault(
  db: Db,
  kind: 'item' | 'renewal',
  id: string,
  vaultId: string,
): Promise<Result<null>> {
  await freshSync();
  const t = kind === 'item' ? items : renewals;
  const row = db.select({ s: t.server_seq }).from(t).where(eq(t.id, id)).get();
  if (!row?.s) {
    const full = kind === 'item' && unbackedItems(db).has(id);
    const reason = full ? 'not_backed_up' : 'offline';
    return { ok: false, reason };
  }
  return kind === 'item'
    ? change('item_move', { item: id, to_vault: vaultId })
    : change('renewal_move', { renewal: id, to_vault: vaultId });
}

// Invites ---------------------------------------------------------------------------------------------

export interface WaitingInvite {
  id: string;
  role: Role;
  expires_at: string;
}
export interface Invite extends WaitingInvite {
  code: string;
}
export interface InvitePreview {
  vault_id: string;
  vault_name: string;
  role: Role;
  invited_by: string;
  members: string[];
  items: number;
  state: 'open' | 'member' | 'other_family';
}

export function createInvite(v: string, as_role: Role) {
  track('family_invite_sent', { role: as_role });
  return ask<Invite>('vault_invite', { v, as_role });
}
export const setInviteRole = (invite: string, as_role: Role) =>
  ask<null>('vault_invite_role', { invite, as_role });
export const cancelInvite = (invite: string) => ask<null>('vault_invite_cancel', { invite });
export const previewInvite = (code: string) => ask<InvitePreview>('vault_invite_preview', { code });
export const joinFamily = (code: string) => change<string>('vault_join', { code });

/** Invites not used yet (owners and admins only); null when offline */
export async function waitingInvites(vaultId: string): Promise<WaitingInvite[] | null> {
  const { data, error } = await supabase
    .from('vault_invites')
    .select('id, role, expires_at')
    .eq('vault_id', vaultId)
    .order('created_at');
  return error ? null : (data as WaitingInvite[]);
}

/**
 * The link in an invite. Until Sambhal has its own website address (EXPO_PUBLIC_SITE_URL), only the
 * app's own link exists: it works in the QR code, and people type the code otherwise.
 */
export const inviteLink = (code: string) =>
  config.siteUrl ? `${config.siteUrl}/j/${code}` : `sambhal://j/${code}`;

/** The code in what someone typed, pasted or scanned: a code or a link. Null if there is none. */
export function readInviteCode(text: string): string | null {
  const last = text.trim().split(/[?#]/)[0]!.split('/').pop() ?? '';
  const code = last.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : null;
}
