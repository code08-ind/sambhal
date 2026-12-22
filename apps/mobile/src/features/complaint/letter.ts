// The complaint letter (FR-CLM-7). The facts (product, numbers, dates) and the name are always put in
// here, on the phone. The middle comes from the AI (ai-complaint-draft) or, without it, from the plain
// letter below.
import { formatDate } from '@sambhal/shared';
import { brandOf } from '@/features/claims/kit';
import type { Language } from '@sambhal/shared/i18n';
import { and, eq, isNull } from 'drizzle-orm';
import { coverages, items } from '@/db/schema';
import type { Db } from '@/db/types';
import { useAsk } from '@/features/ask/store';
import { getClaim, timeline } from '@/features/claims/model';
import { callFunction } from '@/lib/functions';
import i18n from '@/lib/i18n';
import { pendingCount } from '@/sync/local';
import { syncNow } from '@/sync/runner';

export interface Choices {
  problem: string;
  wants: 'repair' | 'replacement' | 'refund';
  tone: 'polite' | 'firm';
  language: Language;
}
/** The AI's part, or the plain letter's */
export interface Middle {
  subject: string;
  paragraphs: string[];
}

export interface Case {
  claimId: string;
  itemId: string;
  vaultId: string;
  name: string;
  brand: string;
  model: string | null;
  serial: string | null;
  ticket: string | null;
  boughtOn: string | null;
  store: string | null;
  coveredUntil: string | null;
  openedOn: string;
  refusedOn: string;
  reason: string | null;
  fault: string | null;
}

/** A refused claim with what the letter needs; null when it isn't there or wasn't refused */
export function caseOf(db: Db, claimId: string): Case | null {
  const d = getClaim(db, claimId);
  const item =
    d &&
    db
      .select()
      .from(items)
      .where(and(eq(items.id, d.claim.item_id), isNull(items.deleted_at)))
      .get();
  if (!d || !item || d.claim.status !== 'rejected') return null;
  const { claim, events } = d;
  const cover = claim.coverage_id
    ? db.select().from(coverages).where(eq(coverages.id, claim.coverage_id)).get()
    : undefined;
  return {
    claimId,
    itemId: item.id,
    vaultId: claim.vault_id,
    name: item.name,
    brand: brandOf(item),
    model: item.model,
    serial: item.serial_no,
    ticket: claim.ticket_no,
    boughtOn: item.purchase_date,
    store: item.store_name,
    coveredUntil: cover?.ends_on ?? null,
    openedOn: claim.opened_on,
    refusedOn: timeline(d).find((s) => s.key === 'rejected')?.date ?? claim.opened_on,
    reason: events.find((e) => e.status === 'rejected' && !e.channel && e.note)?.note ?? null,
    fault: claim.fault_text,
  };
}

const stop = (s: string, language: Language) =>
  s.trim().replace(/[.।!?]?$/, (end) => end || (language === 'hi' ? '।' : '.'));

/** The letter without AI */
export function plainMiddle(c: Case, w: Choices): Middle {
  const t = i18n.getFixedT(w.language);
  const day = (d: string) => formatDate(d, w.language);
  return {
    subject: t('complaint.plain.subject', { name: c.name }),
    paragraphs: [
      [
        c.boughtOn
          ? t(c.store ? 'complaint.plain.boughtAt' : 'complaint.plain.bought', {
              name: c.name,
              date: day(c.boughtOn),
              store: c.store,
            })
          : t('complaint.plain.own', { name: c.name }),
        c.coveredUntil ? t('complaint.plain.covered', { date: day(c.coveredUntil) }) : null,
      ]
        .filter(Boolean)
        .join(' '),
      stop(w.problem, w.language),
      [
        t('complaint.plain.refused', { date: day(c.refusedOn) }),
        c.reason
          ? t('complaint.plain.reason', { reason: c.reason.trim().replace(/[.।]$/, '') })
          : null,
        t('complaint.plain.again'),
      ]
        .filter(Boolean)
        .join(' '),
      [
        t(`complaint.plain.${w.wants}`),
        t(w.tone === 'firm' ? 'complaint.plain.firm' : 'complaint.plain.polite'),
      ].join(' '),
    ],
  };
}

/** The whole letter, below the subject: greeting, the middle, the product's numbers, and the sender */
export function letterBody(
  c: Case,
  middle: Middle,
  language: Language,
  from: { name: string; phone: string } | null,
): string {
  const t = i18n.getFixedT(language);
  const rows = [
    [t('complaint.product'), c.name],
    [t('claim.model'), c.model],
    [t('claim.serial'), c.serial],
    [t('claim.complaintNo'), c.ticket],
  ].flatMap(([label, value]) => (value ? [`${label}: ${value}`] : []));
  return [
    t('complaint.greeting'),
    ...middle.paragraphs,
    rows.join('\n'),
    [t('complaint.yours'), from?.name.trim(), from?.phone.trim()].filter(Boolean).join('\n'),
  ].join('\n\n');
}

/** What happened when, for the page after the letter */
export function timelineRows(db: Db, c: Case, language: Language): [string, string][] {
  const d = getClaim(db, c.claimId);
  if (!d) return [];
  const t = i18n.getFixedT(language);
  return timeline(d)
    .filter((s) => s.date)
    .map((s) => [
      formatDate(s.date!, language),
      [
        t(`claim.${s.key}`),
        s.channel && t(`claim.channel.${s.channel}`),
        s.key === 'rejected' ? c.reason : null,
      ]
        .filter(Boolean)
        .join(' · '),
    ]);
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The letter as the PDF's first page; the papers follow it */
export function letterHtml(
  letter: { to: string; date: string; subject: string; body: string },
  rows: [string, string][],
  language: Language,
): string {
  const t = i18n.getFixedT(language);
  return `<html><head><meta charset="utf-8"/><style>
body{font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#111214;padding:48px;font-size:14px;line-height:1.6}
p{margin:0 0 14px;white-space:pre-wrap}h2{font-size:16px;margin:32px 0 8px}
table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #E6E6E3;padding:8px 0;vertical-align:top}
td:first-child{color:#5B5F66;width:30%}tr{page-break-inside:avoid}
</style></head><body>
<p>${esc(letter.date)}</p><p>${esc(letter.to)}</p><p><b>${esc(letter.subject)}</b></p>
${letter.body
  .split(/\n{2,}/)
  .map((p) => `<p>${esc(p)}</p>`)
  .join('')}
${
  rows.length
    ? `<h2>${esc(t('complaint.timeline'))}</h2><table>${rows
        .map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`)
        .join('')}</table>`
    : ''
}
</body></html>`;
}

/** The AI's middle, or why there is none (the plain letter is used then) */
export async function askForMiddle(
  db: Db,
  claimId: string,
  w: Choices,
): Promise<Middle | 'quota' | 'failed'> {
  if (pendingCount(db)) await syncNow(); // the server writes from the claim as it has it
  const res = await callFunction('ai-complaint-draft', 'POST', { claim_id: claimId, ...w });
  if (!res?.ok) return 'failed';
  const said = (await res.json()) as {
    outcome: string;
    letter?: Middle;
    usage?: { used: number; limit: number };
  };
  if (said.usage) useAsk.setState({ status: { available: true, ...said.usage } });
  if (said.outcome === 'ok' && said.letter) return said.letter;
  return said.outcome === 'quota' ? 'quota' : 'failed';
}
