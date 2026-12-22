// The claim kit (FR-CLM-3): the message to the brand, in English or Hindi whatever the app's
// language, and the cover page of the kit PDF.
import {
  brandOf as brandFrom,
  claimMessage as messageFor,
  type KitFacts,
  kitRows,
  makerOf as makerFrom,
} from '@sambhal/shared';
import type { Language } from '@sambhal/shared/i18n';
import i18n from '@/lib/i18n';

import { knownBrands } from '@/features/serviceCentres/store';

export { brandContext, type KitFacts } from '@sambhal/shared';

type Named = { brand: string | null; name: string; store_name?: string | null };
/** The maker, also knowing the brands we hold service numbers for */
export const makerOf = (item: Named) => makerFrom(item, knownBrands());
/** Whom to write to: the maker, else the shop, else '' */
export const brandOf = (item: Named) => brandFrom(item, knownBrands());

export const claimMessage = (f: KitFacts, language: Language): string =>
  messageFor(f, language, i18n.getFixedT(language));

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
  return `<html><head><meta charset="utf-8"/><style>
body{font-family:'Noto Sans Devanagari','Inter',sans-serif;color:#111214;padding:40px;font-size:14px;line-height:1.5}
h1{font-size:22px;margin:0 0 4px}p.sub{color:#5B5F66;margin:0 0 24px}
table{border-collapse:collapse;width:100%;margin-bottom:24px}td{border-bottom:1px solid #E6E6E3;padding:8px 0}
td:first-child{color:#5B5F66;width:35%}.msg{background:#F7F7F5;border-radius:12px;padding:16px}
img{max-width:100%;max-height:360px;margin-top:24px;border-radius:12px}
</style></head><body>
<h1>${esc(t('claim.kitTitle'))}</h1><p class="sub">${esc(f.brand)} · ${esc(f.name)}</p>
<table>${kitRows(f, language, t)
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`)
    .join('')}</table>
<div class="msg">${esc(message)}</div>
${photo ? `<img src="${photo}"/>` : ''}
<p class="sub" style="margin-top:24px">${esc(t('claim.kitFooter'))}</p>
</body></html>`;
}
