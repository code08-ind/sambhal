// "Is this covered?" (FR-CLM-6): which papers can be read, and the question to the server (ai-ask).
// Off, and not mentioned anywhere, until the server has an AI key.
import type { Language } from '@sambhal/shared/i18n';
import type { TFunction } from 'i18next';
import { db } from '@/db/client';
import { sendNow } from '@/features/backup/engine';
import { useBackup } from '@/features/backup/store';
import { documentsFor, type ItemDocument } from '@/features/capture/documents';
import { fileExists } from '@/features/capture/native';
import { claimCoverage } from '@/features/claims/model';
import type { CoverageNow, ItemDetail } from '@/features/items/model';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';
import { type AskStatus, useAsk } from './store';

export { useAsk };

/** Once while the app is open; every answer brings the new count */
export async function loadAskStatus(): Promise<void> {
  if (useAsk.getState().status) return;
  const res = await callFunction('ai-ask');
  if (res?.ok) useAsk.setState({ status: (await res.json()) as AskStatus });
}

export interface Answer {
  verdict: 'covered' | 'not_covered' | 'unclear' | 'info';
  text: string | null;
  quotes: { text: string; document_id: string | null; page: number | null }[];
}
export type Asked =
  | { outcome: 'ok'; job: string; answer: Answer }
  | { outcome: 'no_papers' | 'consent_off' | 'too_fast' | 'quota' | 'failed' | 'offline' };

/** The server takes this many; the ones most likely to have the terms first */
export const MAX_PAPERS = 5;
const ORDER = ['warranty_card', 'policy', 'manual', 'certificate', 'invoice', 'other', 'photo'];

/** Papers of a thing the AI can read: on the backup, or here and able to go there */
export function papersOf(itemId: string): ItemDocument[] {
  if (!useBackup.getState().status?.available) return [];
  return documentsFor(db, { kind: 'item', id: itemId })
    .filter((d) => d.upload_state === 'uploaded' || (d.localUri && fileExists(d.localUri)))
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** The coverage the typed terms belong to: the thing's own warranty */
export const termsCoverage = (detail: ItemDetail): CoverageNow | null =>
  claimCoverage(detail).coverage ??
  detail.coverages.find((c) => c.kind !== 'return_window') ??
  null;

/** Questions to start with; a part with its own warranty gets one */
export function examples(detail: ItemDetail, t: TFunction, language: Language): string[] {
  const part = detail.coverages.find((c) => c.kind === 'part_warranty' && c.part_name)?.part_name;
  return [
    part
      ? t('ask.try.part', { part: language === 'hi' ? part : part.toLocaleLowerCase() })
      : t('ask.try.stops'),
    t('ask.try.visit'),
    t('ask.try.power'),
    t('ask.try.claim'),
  ];
}

export async function askQuestion(
  itemId: string,
  question: string,
  papers: readonly ItemDocument[],
): Promise<Asked> {
  // The server reads the papers from the backup, and the terms as they were last synced
  if (pendingCount(db)) await syncNow();
  await sendNow(papers.filter((d) => d.upload_state !== 'uploaded').map((d) => d.id));
  const res = await callFunction('ai-ask', 'POST', {
    item_id: itemId,
    question,
    document_ids: papers.map((d) => d.id),
  });
  if (!res) return { outcome: 'offline' };
  if (!res.ok) return { outcome: 'failed' };
  const { usage, ...said } = (await res.json()) as Asked & {
    usage: { used: number; limit: number };
  };
  useAsk.setState({ status: { available: true, ...usage } });
  return said;
}

/** Thumbs up or down. Only that is kept, not what was asked. */
export const rate = (job: string, good: boolean) =>
  void supabase.rpc('ai_rate', { job, good }).then(
    () => undefined,
    () => undefined,
  );
