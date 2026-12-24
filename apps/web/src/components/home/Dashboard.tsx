// The web dashboard beside the phone (Designs/Web - Items), changing with the same four steps
import {
  AirVent,
  Bell,
  Blend,
  CalendarDays,
  Check,
  FileCheck,
  LoaderCircle,
  type LucideIcon,
  Package,
  Plus,
  Refrigerator,
  Search,
  Settings,
  Tv,
  Users,
  WashingMachine,
} from 'lucide-react';
import { homeText } from '@/homeText';
import type { Lang } from '@/site';
import { text } from '@/text';
import { BillMark } from './art';
import css from './home.module.css';

const tones = {
  covered: { chip: 'bg-covered-50 text-covered-600', bar: 'bg-covered-dot' },
  soon: { chip: 'bg-expiring-50 text-expiring-700', bar: 'bg-expiring-dot' },
  over: { chip: 'bg-expired-50 text-expired-700', bar: 'bg-line' },
};
const row = 'grid grid-cols-[2.2fr_1.3fr_1fr_1.1fr] items-center gap-3 px-4';

export function Dashboard({ lang, step }: { lang: Lang; step: number }) {
  const t = homeText[lang].window;
  const { app } = homeText[lang];
  const menu: [LucideIcon, string][] = [
    [Package, t.items],
    [CalendarDays, t.calendar],
    [Users, t.family],
    [Settings, t.settings],
  ];
  const things: [LucideIcon, string, string, number, keyof typeof tones, string][] = [
    [WashingMachine, app.thing, app.bill.shop, 10, 'covered', app.covered],
    [Refrigerator, t.fridge, 'Croma', 1, 'soon', t.left],
    [Tv, t.tv, 'Reliance Digital', 6, 'covered', app.covered],
    [Blend, t.mixer, 'Amazon', 4, 'covered', app.covered],
    [AirVent, t.ac, 'Vijay Sales', 0, 'over', t.ended],
  ];
  const Toast = [LoaderCircle, Check, Bell, FileCheck][step]!;
  return (
    <div
      aria-hidden
      className={`${css.window} flex h-full overflow-hidden rounded-lg border border-line bg-canvas text-ink-900`}
    >
      <div className="flex w-40 shrink-0 flex-col gap-1 bg-surface p-3">
        <span className="flex items-center gap-2 px-2 pb-4 pt-2 text-label font-semibold">
          <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-brand-start">
            <BillMark size={18} />
          </span>
          {text[lang].name}
        </span>
        {menu.map(([Icon, label], i) => (
          <span
            key={label}
            className={`flex items-center gap-2.5 rounded-pill px-3 py-2 text-caption ${i ? 'text-ink-600' : 'bg-brand-50 font-semibold text-brand-700'}`}
          >
            <Icon size={16} /> {label}
          </span>
        ))}
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col p-4 pr-14">
        <div className="flex items-center gap-3 pb-4">
          <span className="flex h-9 max-w-[290px] flex-1 items-center gap-2 truncate rounded-pill bg-surface px-3 text-micro font-normal text-ink-600">
            <Search size={14} className="shrink-0" /> <span className="truncate">{t.search}</span>
          </span>
          <span className="flex h-9 items-center gap-1.5 rounded-pill bg-primary px-4 text-micro font-semibold text-on-primary">
            <Plus size={14} /> {t.add}
          </span>
        </div>
        <p className="pb-2 text-caption text-ink-600">
          {t.count.replace('{n}', step ? '38' : '37')}
        </p>
        <div className="overflow-hidden rounded-md bg-surface">
          <div className={`${row} py-2.5 text-micro text-ink-600`}>
            {t.columns.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
          {things.map(([Icon, name, shop, bars, tone, label], i) => {
            const marked = (i === 0 && (step === 1 || step === 3)) || (i === 1 && step === 2);
            if (i === 0 && step === 0) {
              return (
                <div key="reading" className={`${row} min-h-[62px] border-t border-line`}>
                  <span className="flex items-center gap-3 text-caption text-ink-600">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface-2">
                      <LoaderCircle size={17} className="motion-safe:animate-spin" />
                    </span>
                    {t.reading}
                  </span>
                  {[72, 88, 60].map((w) => (
                    <span
                      key={w}
                      className={`${css.shimmer} h-2.5 rounded-pill bg-line`}
                      style={{ width: `${w}%` }}
                    />
                  ))}
                </div>
              );
            }
            return (
              <div
                key={`${name}${marked}`}
                className={`${row} min-h-[62px] border-t border-line ${marked ? `${css.fresh} bg-surface-2` : ''}`}
              >
                <span className="flex items-center gap-3 text-caption font-semibold leading-tight">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-brand-700">
                    <Icon size={17} />
                  </span>
                  {name}
                </span>
                <span className="text-caption">{shop}</span>
                <span className="flex h-3.5 gap-[2px]">
                  {Array.from({ length: 10 }, (_, n) => (
                    <span
                      key={n}
                      className={`w-[4px] rounded-[1px] ${n < bars ? tones[tone].bar : 'bg-line'}`}
                    />
                  ))}
                </span>
                <span>
                  <span
                    className={`inline-block whitespace-nowrap rounded-pill px-2.5 py-1 text-micro font-semibold ${tones[tone].chip}`}
                  >
                    {label}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <span
          key={step}
          className={`${css.enter} absolute bottom-4 left-4 flex items-center gap-2.5 rounded-pill bg-[#111214] py-2.5 pl-3 pr-5 text-caption font-semibold text-white shadow-2`}
        >
          <Toast size={17} className={`text-[#5CCB7E] ${step ? '' : 'motion-safe:animate-spin'}`} />
          {t.toast[step]}
        </span>
      </div>
    </div>
  );
}
