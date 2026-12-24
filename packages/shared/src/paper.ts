// The one look of every document Sambhal makes (claim, export, resale summary, complaint letter,
// recovery code): logo and name, title, date and reference on top, sections below, and a last line.
// Plain HTML, printed to PDF by the phone or the browser, so Hindi comes out right. Every rule is
// under .paper, so the website can show the same document inside a page.
import type { Language } from './i18n';
import type { Translate } from './items';

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The mark on the app's icon (apps/mobile/assets/icon.svg) */
const LOGO = `<svg width="38" height="38" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><rect width="48" height="48" rx="11" fill="#0F6B3A"/><g transform="translate(7.2 7.2) scale(.7)"><path d="M12 10C12 8.343 13.343 7 15 7H28L36 15V31.5L23.5 40.5L12 31.5V10Z" fill="#fff" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="M28 7V15H36Z" fill="#A9D8BB"/><path d="M17.5 24.5L22.5 29.5L31.5 19.5" fill="none" stroke="#0F6B3A" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></g></svg>`;

const CSS = `
.paper{font-family:'DM Sans','Noto Sans','Noto Sans Devanagari',Roboto,Arial,sans-serif;color:#111214;font-size:11px;line-height:1.5;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%}
.paper *{box-sizing:border-box}
.paper table{border-collapse:collapse;width:100%}
.paper .sheet>thead td,.paper .sheet>tfoot td{height:26px;padding:0}
.paper .sheet>tbody>tr>td{padding:0 40px;vertical-align:top}
.paper .top td{padding:0 0 12px;vertical-align:middle;border-bottom:2px solid #0F6B3A}
.paper .top .mark{width:50px}.paper .top .name{font-size:19px;font-weight:700;color:#0F6B3A;line-height:1.2}
.paper .top .tag{color:#5B5F66;font-size:10px}.paper .top .ref{text-align:right;white-space:nowrap;color:#5B5F66;font-size:10px}
.paper .top .ref b{color:#111214}
.paper h1{font-size:21px;line-height:1.25;margin:18px 0 2px;font-weight:700}
.paper .sub{color:#5B5F66;margin:0}
.paper h2{font-size:12.5px;font-weight:700;color:#0F6B3A;margin:12px 0 2px;break-after:avoid;page-break-after:avoid}
.paper tr{break-inside:avoid;page-break-inside:avoid}.paper .sheet>tbody>tr{break-inside:auto;page-break-inside:auto}
.paper .facts td{border-bottom:1px solid #E6E6E3;padding:3px 0;vertical-align:top}
.paper .facts td:first-child{color:#5B5F66;width:34%;padding-right:14px}.paper .facts td:last-child{font-weight:600}
.paper .grid{table-layout:auto;margin-top:4px}.paper .grid th{background:#EFF6F1;color:#0F6B3A;text-align:left;font-size:10px;font-weight:700;padding:6px 7px}
.paper .grid td{border-bottom:1px solid #E6E6E3;padding:6px 7px;vertical-align:top;font-size:10.5px}
.paper .grid .num{text-align:right;white-space:nowrap}.paper .soft{color:#5B5F66;font-size:10px;font-weight:400}
.paper .totals{margin-top:14px;table-layout:fixed}.paper .totals td{background:#F5F6F4;padding:9px 11px;border-left:3px solid #fff}
.paper .totals td:first-child{border-left:0}.paper .totals b{display:block;font-size:16px;line-height:1.3}
.paper .box{background:#F5F6F4;border-radius:8px;padding:11px 13px;margin-top:4px;white-space:pre-wrap;break-inside:avoid}
.paper img.photo{display:block;max-width:100%;max-height:250px;margin-top:8px;border-radius:8px}
.paper ol{margin:4px 0 0;padding-left:18px}
.paper .sign{margin-top:28px;break-inside:avoid;page-break-inside:avoid}.paper .sign td{width:50%;padding-right:30px;vertical-align:bottom}
.paper .sign .line{border-top:1px solid #111214;padding-top:4px;color:#5B5F66}
.paper .end{margin-top:16px;border-top:1px solid #E6E6E3;padding-top:8px;color:#5B5F66;font-size:9.5px}
.paper .letter p{margin:0 0 11px;white-space:pre-wrap;font-size:12px;line-height:1.6}`;

/** Names and values, one under the other. What isn't known is left out. */
export const paperFacts = (rows: readonly (readonly [string, string | null | undefined])[]) => {
  const known = rows.filter((r): r is [string, string] => !!r[1]?.trim());
  return known.length
    ? `<table class="facts">${known.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`
    : '';
};

/** A heading and what is under it; nothing when there is nothing */
export const paperSection = (title: string, html: string) =>
  html ? `<h2>${esc(title)}</h2>${html}` : '';

/** `html`: the cells are HTML already (made with `esc`) */
export const paperTable = (
  head: readonly string[],
  rows: readonly (readonly string[])[],
  numbers: readonly number[] = [],
) => {
  const c = (i: number) => (numbers.includes(i) ? ' class="num"' : '');
  return rows.length
    ? `<table class="grid"><thead><tr>${head.map((h, i) => `<th${c(i)}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((v, i) => `<td${c(i)}>${v}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`
    : '';
};

export const paperTotals = (all: readonly (readonly [string, string])[]) =>
  `<table class="totals"><tr>${all.map(([k, v]) => `<td><b>${esc(v)}</b>${esc(k)}</td>`).join('')}</tr></table>`;

export interface Paper {
  title?: string;
  sub?: string;
  /** As written, "23 Dec 2026" */
  date: string;
  reference?: string;
  /** HTML, from the functions above */
  body: string;
  /** Before "Made with Sambhal" */
  end?: string;
}

/** The document itself, to stand in a page */
export function paperInside(p: Paper, t: Translate): string {
  // The empty head and foot of the outer table repeat on every page: its top and bottom margins
  return `<style>${CSS}</style><div class="paper"><table class="sheet"><thead><tr><td></td></tr></thead><tfoot><tr><td></td></tr></tfoot><tbody><tr><td>
<table class="top"><tr><td class="mark">${LOGO}</td><td><div class="name">${esc(t('app.name'))}</div><div class="tag">${esc(t('paper.tag'))}</div></td><td class="ref">${esc(t('paper.date'))}: <b>${esc(p.date)}</b>${p.reference ? `<br/>${esc(t('paper.reference'))}: <b>${esc(p.reference)}</b>` : ''}</td></tr></table>
${p.title ? `<h1>${esc(p.title)}</h1>` : '<div style="height:18px"></div>'}${p.sub ? `<p class="sub">${esc(p.sub)}</p>` : ''}
${p.body}
<div class="end">${esc([p.end, t('paper.made')].filter(Boolean).join(' · '))} · sambhal.roznio.com</div>
</td></tr></tbody></table></div>`;
}

/** The whole file, to print */
export const paperHtml = (p: Paper, language: Language, t: Translate): string =>
  `<!doctype html><html lang="${language}"><head><meta charset="utf-8"/><title>${esc(p.title ?? t('app.name'))}</title><style>@page{margin:0}html,body{margin:0;padding:0}</style></head><body>${paperInside(p, t)}</body></html>`;
