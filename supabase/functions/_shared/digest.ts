// The monthly summary email (FR-REM-6; Designs/Email - Monthly summary). Plain tables and inline
// styles: mail apps know little else. Names come from the person's own things, so all of it is escaped.
import { dateText, type Lang, shownName } from './reminderText.ts';

export interface DigestContents {
  things: number;
  covered: number;
  ending: number;
  due: number;
  added: number;
  ending_list: { name: string; kind: string; part: string | null; ends_on: string }[];
  due_list: { title: string; due_on: string; kind: string }[];
  added_list: { name: string; covered_until: string | null }[];
}
export interface Digest {
  user_id: string;
  email: string;
  name: string;
  lang: Lang;
  stop_token: string;
  /** 'YYYY-MM-DD', theirs */
  today: string;
  contents: DigestContents;
}

const MONTHS: Record<Lang, string[]> = {
  en: 'January February March April May June July August September October November December'.split(
    ' ',
  ),
  hi: 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर'.split(' '),
};

const W = {
  en: {
    name: 'Sambhal',
    title: (m: string) => `${m} at a glance`,
    hello: (n: string) => `Namaste ${n}, here’s what needs you this month.`,
    quiet: (n: string) => `Namaste ${n}, nothing needs you this month.`,
    covered: 'covered',
    ending: 'ending soon',
    due: (n: number) => (n === 1 ? 'renewal due' : 'renewals due'),
    endingTitle: 'Ending soon',
    dueTitle: 'Renewals due',
    addedTitle: (m: string) => `Added in ${m}`,
    kind: {
      warranty: 'warranty',
      extended_warranty: 'extended warranty',
      part_warranty: 'part warranty',
      return_window: 'return window',
      amc: 'AMC',
      insurance: 'insurance',
    } as Record<string, string>,
    ends: (what: string, date: string) => `${what} ends ${date}`,
    left: (d: number) => (d === 0 ? 'last day today' : d === 1 ? '1 day left' : `${d} days left`),
    overdue: 'overdue',
    until: (date: string) => `covered until ${date}`,
    noCover: 'no warranty saved',
    more: (n: number) => `and ${n} more`,
    open: 'Open Sambhal',
    why: 'You get this because you turned on the monthly summary.',
    stop: 'Stop these emails',
    privacy: 'Privacy policy',
  },
  hi: {
    name: 'संभाल',
    title: (m: string) => `${m} एक नज़र में`,
    hello: (n: string) => `नमस्ते ${n}, इस महीने इन बातों का ध्यान रखें।`,
    quiet: (n: string) => `नमस्ते ${n}, इस महीने आपको कुछ नहीं करना है।`,
    covered: 'वारंटी में',
    ending: 'जल्द ख़त्म',
    due: (_: number) => 'रिन्यू होने हैं',
    endingTitle: 'जल्द ख़त्म होने वाली',
    dueTitle: 'रिन्यू होने हैं',
    addedTitle: (m: string) => `${m} में जोड़ी गईं`,
    kind: {
      warranty: 'वारंटी',
      extended_warranty: 'एक्सटेंडेड वारंटी',
      part_warranty: 'पार्ट की वारंटी',
      return_window: 'वापसी की अवधि',
      amc: 'AMC',
      insurance: 'बीमा',
    } as Record<string, string>,
    ends: (what: string, date: string) => `${what} ${date} तक`,
    left: (d: number) => (d === 0 ? 'आज आख़िरी दिन' : `${d} दिन बाकी`),
    overdue: 'तारीख निकल गई',
    until: (date: string) => `${date} तक कवर`,
    noCover: 'कोई वारंटी सेव नहीं है',
    more: (n: number) => `और ${n}`,
    open: 'संभाल खोलें',
    why: 'यह ईमेल इसलिए आया है क्योंकि आपने मासिक सारांश चालू किया है।',
    stop: 'ये ईमेल बंद करें',
    privacy: 'गोपनीयता नीति',
  },
} satisfies Record<Lang, unknown>;

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Nothing at home yet: no email this month */
export const isEmpty = (c: DigestContents) => c.things === 0 && c.due === 0;

export function digestEmail(d: Digest, siteUrl: string, stopUrl: string) {
  const { lang, contents: c, today } = d;
  const w = W[lang];
  const month = Number(today.slice(5, 7)) - 1;
  const title = w.title(MONTHS[lang][month]!);
  const base = lang === 'hi' ? `${siteUrl}/hi` : siteUrl;
  const hello = (c.ending || c.due ? w.hello : w.quiet)(d.name);
  const sections: { title: string; total: number; rows: string[][] }[] = [
    {
      title: w.endingTitle,
      total: c.ending,
      rows: c.ending_list.map((e) => [
        shownName(e.name, lang),
        w.ends(
          e.kind === 'part_warranty' && e.part
            ? `${shownName(e.part, lang)} ${w.kind.warranty}`
            : (w.kind[e.kind] ?? ''),
          dateText(e.ends_on, lang),
        ),
        w.left(daysBetween(today, e.ends_on)).replaceAll(' ', '\u00a0'),
      ]),
    },
    {
      title: w.dueTitle,
      total: c.due,
      rows: c.due_list.map((r) => [
        shownName(r.title, lang),
        dateText(r.due_on, lang),
        ...(r.due_on < today ? [w.overdue] : []),
      ]),
    },
    {
      title: w.addedTitle(MONTHS[lang][(month + 11) % 12]!),
      total: c.added,
      rows: c.added_list.map((a) => [
        shownName(a.name, lang),
        a.covered_until ? w.until(dateText(a.covered_until, lang)) : w.noCover,
      ]),
    },
  ].filter((s) => s.rows.length);
  const tiles: [number, string][] = [
    [c.covered, w.covered],
    [c.ending, w.ending],
    [c.due, w.due(c.due)],
  ];
  const links = {
    open: `${base}/app`,
    stop: `${base}/stop-emails#${d.stop_token}`,
    privacy: `${base}/privacy`,
  };

  const font = "font-family:Inter,'Noto Sans Devanagari',Arial,sans-serif";
  const html = `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only"><title>${esc(title)}</title></head>
<body style="margin:0;background:#F3F3F1;${font};color:#111214">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 8px 16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="28" height="28" align="center" style="background:#0F6B3A;border-radius:8px;color:#FFFFFF;font-size:17px;line-height:28px;font-weight:700">&#10003;</td><td style="padding-left:10px;font-size:18px;font-weight:600;color:#0F6B3A">${w.name}</td></tr></table></td></tr>
<tr><td style="background:#FFFFFF;border-radius:20px;padding:28px 24px;color:#111214">
<h1 style="margin:0 0 8px;font-size:26px;line-height:34px">${esc(title)}</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#5B5F66">${esc(hello)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${tiles
    .map(
      ([n, label], i) =>
        `<td width="32%" valign="top" style="background:#F7F7F5;border-radius:12px;padding:14px 10px"><div style="font-size:24px;font-weight:600;color:${i === 1 && n ? '#8A5300' : '#111214'}">${n}</div><div style="font-size:13px;line-height:18px;color:#5B5F66">${esc(label)}</div></td>`,
    )
    .join('<td width="2%"></td>')}</tr></table>
${sections
  .map(
    (s) =>
      `<h2 style="margin:28px 0 8px;font-size:17px">${esc(s.title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.rows
        .map(
          ([name, ...rest]) =>
            `<tr><td style="background:#F7F7F5;border-radius:12px;padding:12px 14px;font-size:15px;line-height:22px"><b>${esc(name!)}</b><br><span style="color:#5B5F66">${esc(rest.join(' · '))}</span></td></tr>`,
        )
        .join(
          '<tr><td height="8" style="font-size:0;line-height:8px">&nbsp;</td></tr>',
        )}</table>${s.total > s.rows.length ? `<p style="margin:8px 0 0;font-size:14px;color:#5B5F66">${w.more(s.total - s.rows.length)}</p>` : ''}`,
  )
  .join('\n')}
<p style="margin:28px 0 0"><a href="${esc(links.open)}" style="display:block;text-align:center;background:#111214;color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600;border-radius:999px;padding:14px 28px">${w.open}</a></p>
</td></tr>
<tr><td align="center" style="padding:20px 8px;font-size:13px;line-height:20px;color:#5B5F66">${w.why}<br>
<a href="${esc(links.stop)}" style="color:#5B5F66">${w.stop}</a> · <a href="${esc(links.privacy)}" style="color:#5B5F66">${w.privacy}</a></td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    title,
    hello,
    tiles.map(([n, label]) => `${n} ${label}`).join(' · '),
    ...sections.map((s) =>
      [
        s.title,
        ...s.rows.map((r) => `- ${r.join(' · ')}`),
        ...(s.total > s.rows.length ? [w.more(s.total - s.rows.length)] : []),
      ].join('\n'),
    ),
    `${w.open}: ${links.open}`,
    `${w.why}\n${w.stop}: ${links.stop}`,
  ].join('\n\n');
  return { to: d.email, subject: `${w.name}: ${title}`, html, text, stopUrl };
}

/** Where a mail app's own "Unsubscribe" button posts to */
export const oneClickUrl = (token: string) =>
  `${Deno.env.get('SUPABASE_URL') ?? ''}/functions/v1/email-stop?t=${token}`;
