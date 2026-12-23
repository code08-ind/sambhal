// What the phone on the home page shows, one scene for each step: scan, details, reminder, claim.
// Drawn after the app's own screens (Designs/Scanner, Item Detail, Push notification, Claim Success).
import { formatDate } from '@sambhal/shared';
import { Bell, Car, Check, FileText, Refrigerator, Send, WashingMachine } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Lang } from '@/site';
import { homeText } from '@/homeText';
import css from './home.module.css';

export const after = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

const BOUGHT = '2026-11-28';
const UNTIL = '2028-11-27';

function Scan({ lang }: { lang: Lang }) {
  const t = homeText[lang].app;
  const corner = 'absolute h-9 w-9 border-[#5CCB7E]';
  return (
    <div className="flex h-full flex-col items-center justify-between bg-[#0B0C0D] px-6 pb-7 pt-16 text-white">
      <div className="relative w-full p-3">
        <div className={`${css.lock} absolute inset-0`}>
          <span className={`${corner} left-0 top-0 rounded-tl-md border-l-4 border-t-4`} />
          <span className={`${corner} right-0 top-0 rounded-tr-md border-r-4 border-t-4`} />
          <span className={`${corner} bottom-0 left-0 rounded-bl-md border-b-4 border-l-4`} />
          <span className={`${corner} bottom-0 right-0 rounded-br-md border-b-4 border-r-4`} />
        </div>
        <div
          className={`${css.paper} relative -rotate-2 overflow-hidden rounded-[6px] bg-[#FBFAF5] p-5 text-[#24262A]`}
        >
          <p className="text-label font-semibold">{t.bill.shop}</p>
          <p className="text-micro text-[#5B5F66]">{t.bill.kind}</p>
          <div className="my-4 border-t border-dashed border-[#B9BBB4]" />
          <div className="flex justify-between gap-2 text-micro">
            <span>{t.thing}</span>
            <span>1</span>
          </div>
          <div className="mt-4 flex flex-col gap-2.5">
            {[84, 62, 74, 48].map((w) => (
              <span
                key={w}
                className="h-1.5 rounded-pill bg-[#DAD9D1]"
                style={{ width: `${w}%` }}
              />
            ))}
          </div>
          <div className="my-4 border-t border-dashed border-[#B9BBB4]" />
          <div className="flex items-baseline justify-between">
            <span className="text-label">{t.bill.total}</span>
            <span className="text-headline font-semibold">₹32,990</span>
          </div>
          <span className="mt-3 block text-micro text-[#5B5F66]">{formatDate(BOUGHT, lang)}</span>
          <div className={`${css.scan} absolute inset-x-0 top-0 h-1/4`} />
        </div>
      </div>
      <span className="flex items-center gap-2 rounded-pill bg-[#232427] px-4 py-2 text-caption">
        <span className="h-2 w-2 rounded-pill bg-[#5CCB7E]" />
        {t.hold}
      </span>
      <span className="h-14 w-14 rounded-pill border-4 border-[#5B5F66] bg-white" />
    </div>
  );
}

function Details({ lang }: { lang: Lang }) {
  const t = homeText[lang].app;
  const rows = [
    [t.shop, t.bill.shop],
    [t.bought, formatDate(BOUGHT, lang)],
    [t.price, '₹32,990'],
  ];
  return (
    <div className="flex h-full flex-col gap-3 bg-canvas px-4 pt-14 text-ink-900">
      <div className={`${css.pop} flex flex-col items-center gap-1 pb-2 pt-3`}>
        <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-md bg-surface text-brand-700">
          <WashingMachine size={32} strokeWidth={1.6} />
        </span>
        <span className="text-body font-semibold">{t.thing}</span>
        <span className="text-micro text-ink-600">FHM1408BDL</span>
      </div>
      <div className="rounded-md bg-surface px-4 py-1">
        {rows.map(([k, v], i) => (
          <div
            key={k}
            style={after(350 + i * 260)}
            className={`${css.pop} flex items-center justify-between gap-2 border-line py-2.5 ${i ? 'border-t' : ''}`}
          >
            <span className="flex flex-col">
              <span className="text-micro text-ink-600">{k}</span>
              <span className="text-label font-semibold">{v}</span>
            </span>
            <span className="flex h-5 w-5 items-center justify-center rounded-pill bg-covered-50 text-covered-600">
              <Check size={13} strokeWidth={3} />
            </span>
          </div>
        ))}
      </div>
      <div style={after(1250)} className={`${css.pop} rounded-md bg-surface p-4`}>
        <div className="flex items-center justify-between">
          <span className="text-label font-semibold">{t.warranty}</span>
          <Covered label={t.covered} />
        </div>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="flex h-12 flex-1 items-end gap-[3px]">
            {Array.from({ length: 20 }, (_, i) => (
              <span
                key={i}
                style={after(1450 + i * 35)}
                className={`${css.bar} h-full flex-1 rounded-[2px] bg-covered-dot`}
              />
            ))}
          </div>
          <span className="flex flex-col items-end">
            <span className="text-[32px] font-semibold leading-none">723</span>
            <span className="text-micro">{t.days}</span>
          </span>
        </div>
        <p className="mt-2 text-micro text-ink-600">
          {t.until.replace('{date}', formatDate(UNTIL, lang))}
        </p>
      </div>
    </div>
  );
}

const Covered = ({ label }: { label: string }) => (
  <span className="flex items-center gap-1.5 rounded-pill bg-covered-50 px-2.5 py-1 text-micro font-semibold text-covered-600">
    <span className="h-1.5 w-1.5 rounded-pill bg-covered-dot" />
    {label}
  </span>
);

function Reminder({ lang }: { lang: Lang }) {
  const t = homeText[lang].app;
  const alerts = [
    { icon: Refrigerator, title: t.alert, body: t.alertBody },
    { icon: Car, title: t.second, body: t.secondBody },
  ];
  return (
    <div className={`${css.band} flex h-full flex-col px-3 pt-20 text-white`}>
      <p className="text-center text-label">{t.today}</p>
      <p className="pb-8 text-center font-display text-[72px] font-semibold leading-none tracking-tight">
        9:00
      </p>
      <div className="flex flex-col gap-2.5">
        {alerts.map(({ icon: Icon, title, body }, i) => (
          <div
            key={title}
            style={after(500 + i * 900)}
            className={`${css.drop} flex gap-3 rounded-md bg-white/95 p-3.5 text-[#111214] shadow-2`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#FFF1DA] text-[#8A5300]">
              <Icon size={19} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="flex items-center gap-1 text-micro text-[#5B5F66]">
                <Bell size={11} /> {`${lang === 'hi' ? 'संभाल' : 'Sambhal'} · ${t.now}`}
              </span>
              <span className="text-label font-semibold leading-[18px]">{title}</span>
              <span className="text-micro text-[#5B5F66]">{body}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Claim({ lang }: { lang: Lang }) {
  const t = homeText[lang].app;
  return (
    <div className="flex h-full flex-col gap-4 bg-canvas px-4 pb-6 pt-14 text-ink-900">
      <p className="text-center text-label font-semibold">{t.kit}</p>
      <div
        className={`${css.pop} rounded-lg bg-gradient-to-br from-brand-start to-brand-end p-5 text-white`}
      >
        <WashingMachine size={26} />
        <p className="pt-4 text-headline font-semibold">{t.thing}</p>
        <p className="text-caption">FHM1408BDL</p>
      </div>
      <div className="rounded-md bg-surface px-4 py-1">
        {t.files.map((f, i) => (
          <div
            key={f}
            style={after(400 + i * 320)}
            className={`${css.pop} flex items-center gap-3 border-line py-3 text-label ${i ? 'border-t' : ''}`}
          >
            <FileText size={17} className="text-ink-600" />
            <span className="flex-1">{f}</span>
            <Check size={16} strokeWidth={3} className="text-covered-600" />
          </div>
        ))}
      </div>
      <div style={after(1900)} className={`${css.pop} mt-auto flex flex-col items-center gap-3`}>
        <Covered label={t.kitReady} />
        <span className="flex w-full items-center justify-center gap-2 rounded-pill bg-primary py-3.5 text-label font-semibold text-on-primary">
          <Send size={16} /> {t.send}
        </span>
      </div>
    </div>
  );
}

const scenes: ((p: { lang: Lang }) => ReactNode)[] = [Scan, Details, Reminder, Claim];

/** A picture of the app: the steps beside it say the same in words */
export function Phone({ lang, step }: { lang: Lang; step: number }) {
  return (
    <div
      aria-hidden
      className={`${css.phone} relative h-[600px] w-[292px] overflow-hidden rounded-[46px] border-[9px] border-[#111214] bg-[#111214]`}
    >
      <div className="absolute inset-0 overflow-hidden rounded-[37px]">
        {scenes.map((Scene, i) => (
          <div key={i} className={css.scene} data-on={i === step}>
            <Scene lang={lang} />
          </div>
        ))}
      </div>
      <span className="absolute left-1/2 top-3 h-6 w-20 -translate-x-1/2 rounded-pill bg-[#111214]" />
    </div>
  );
}
