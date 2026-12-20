// Share links (FR-SHR-3): made, listed and stopped on the server (supabase/migrations/*_share_links.sql),
// so these need a connection. The link is shown once: only its hash is kept.
import type { Language } from '@sambhal/shared/i18n';
import { eq } from 'drizzle-orm';
import { items } from '@/db/schema';
import type { Db } from '@/db/types';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';

/** Each has words in `shareLink.error.*` */
export type Reason = 'forbidden' | 'too_many' | 'not_backed_up' | 'offline' | 'failed';
export type Result<T> = { ok: true; data: T } | { ok: false; reason: Reason };

export interface Choices {
  days: 1 | 7 | 30;
  price: boolean;
  service: boolean;
  serial: boolean;
}
export interface MadeLink {
  id: string;
  token: string;
  expires_at: string;
}
export interface SharedLink {
  id: string;
  item_id: string;
  name: string;
  category: string;
  opened: number;
  works: boolean;
  mine: boolean;
  ends_at: string;
}

async function ask<T>(fn: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (!error) return { ok: true, data: data as T };
    if (!error.code) return { ok: false, reason: 'offline' };
    const reason = { forbidden: 'forbidden', too_many: 'too_many', not_found: 'not_backed_up' }[
      error.code === 'P0001' ? error.message : ''
    ] as Reason | undefined;
    return { ok: false, reason: reason ?? 'failed' };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

export async function createLink(db: Db, itemId: string, c: Choices): Promise<Result<MadeLink>> {
  // The page shows what the server has: send what is waiting first
  if (pendingCount(db)) await syncNow();
  const seq = db.select({ s: items.server_seq }).from(items).where(eq(items.id, itemId)).get()?.s;
  const made = await ask<MadeLink>('share_link_create', {
    item: itemId,
    days: c.days,
    price: c.price,
    service: c.service,
    serial: c.serial,
  });
  return made.ok || made.reason !== 'not_backed_up' || !seq
    ? made
    : { ok: false, reason: 'failed' };
}
export const stopLink = (id: string) => ask<null>('share_link_stop', { link: id });
export const listLinks = () => ask<SharedLink[]>('share_links_list');

/** The page opens in the language the person sharing uses; it has a switch */
export const linkUrl = (token: string, language: Language) =>
  `${config.siteUrl}${language === 'hi' ? '/hi' : ''}/s/${token}`;
