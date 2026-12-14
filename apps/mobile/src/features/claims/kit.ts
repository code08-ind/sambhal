// The claim kit's words (FR-CLM-3): the message to the brand, in English or Hindi whatever the
// app's language, and the cover page of the kit PDF.
import { formatDate } from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import i18n from '@/lib/i18n';

export interface KitFacts {
  brand: string;
  name: string;
  model: string | null;
  serial: string | null;
  boughtOn: string | null;
  store: string | null;
  coveredUntil: string | null;
  fault: string;
}

/** The brand to address: the item's brand, else the first word of its name ("LG Washing Machine" -> "LG") */
export function brandOf(item: { brand: string | null; name: string }): string {
  return item.brand?.trim() || item.name.trim().split(/\s+/)[0] || item.name;
}

export function claimMessage(f: KitFacts, language: Language): string {
  const t = i18n.getFixedT(language);
  const ids = [
    f.model ? t('claim.msgModel', { model: f.model }) : null,
    f.serial ? t('claim.msgSerial', { serial: f.serial }) : null,
  ].filter(Boolean);
  const parts = [
    t('claim.msgHello', { brand: f.brand }),
    t('claim.msgItem', {
      name: f.name,
      ids: ids.length ? ` (${ids.join(', ')})` : '',
    }),
    f.boughtOn
      ? t(f.store ? 'claim.msgBoughtAt' : 'claim.msgBought', {
          date: formatDate(f.boughtOn, language),
          store: f.store,
        })
      : null,
    f.coveredUntil ? t('claim.msgCovered', { date: formatDate(f.coveredUntil, language) }) : null,
  ].filter(Boolean);
  const fault = f.fault.trim()
    ? f.fault.trim().replace(/[.।]?$/, language === 'hi' ? '।' : '.')
    : '';
  return [parts.join(' '), fault, t('claim.msgAsk')]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Cover page of the kit PDF: the item's facts and the message */
export function kitCoverHtml(
  f: KitFacts,
  message: string,
  language: Language,
  photo: string | null,
): string {
  const t = i18n.getFixedT(language);
  const rows: [string, string | null][] = [
    [t('claim.item'), f.name],
    [t('claim.model'), f.model],
    [t('claim.serial'), f.serial],
    [
      t('claim.bought'),
      f.boughtOn ? [formatDate(f.boughtOn, language), f.store].filter(Boolean).join(' · ') : null,
    ],
    [t('claim.coveredUntil'), f.coveredUntil ? formatDate(f.coveredUntil, language) : null],
  ];
  return `<html><head><meta charset="utf-8"/><style>
body{font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#111214;padding:40px;font-size:14px;line-height:1.5}
h1{font-size:22px;margin:0 0 4px}p.sub{color:#5B5F66;margin:0 0 24px}
table{border-collapse:collapse;width:100%;margin-bottom:24px}td{border-bottom:1px solid #E6E6E3;padding:8px 0}
td:first-child{color:#5B5F66;width:35%}.msg{background:#F7F7F5;border-radius:12px;padding:16px}
img{max-width:100%;max-height:360px;margin-top:24px;border-radius:12px}
</style></head><body>
<h1>${esc(t('claim.kitTitle'))}</h1><p class="sub">${esc(f.brand)} · ${esc(f.name)}</p>
<table>${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v ?? '')}</td></tr>`)
    .join('')}</table>
<div class="msg">${esc(message)}</div>
${photo ? `<img src="${photo}"/>` : ''}
<p class="sub" style="margin-top:24px">${esc(t('claim.kitFooter'))}</p>
</body></html>`;
}
