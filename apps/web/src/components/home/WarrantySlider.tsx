'use client';
// Drag through a two-year warranty: the bars, days and status are the ones on the app's Item Detail.
import { formatDate } from '@sambhal/shared';
import { useState } from 'react';
import type { Lang } from '@/site';
import { homeText } from '@/homeText';
import { WasherAndTv } from './art';
import css from './home.module.css';

const START = Date.UTC(2026, 10, 28);
const DAYS = 730;
const BARS = 36;
const day = (n: number, lang: Lang) =>
  formatDate(new Date(START + n * 86_400_000).toISOString().slice(0, 10), lang);

const looks = {
  covered: { chip: 'bg-covered-50 text-covered-600', bar: 'bg-covered-dot' },
  soon: { chip: 'bg-expiring-50 text-expiring-700', bar: 'bg-expiring-dot' },
  over: { chip: 'bg-expired-50 text-expired-700', bar: 'bg-expired-dot' },
};

export function WarrantySlider({ lang }: { lang: Lang }) {
  const t = homeText[lang].slider;
  const [gone, setGone] = useState(7);
  const left = Math.max(0, DAYS - gone);
  const status = gone > DAYS ? 'over' : left <= 30 ? 'soon' : 'covered';
  const { chip, bar } = looks[status];
  const full = Math.ceil((left / DAYS) * BARS);
  const name = status === 'soon' && left === 0 ? t.lastDay : t.status[status];
  const said = left === 0 ? name : t.left.replace('{n}', String(left));
  return (
    <div className="grid items-center gap-8 rounded-xl bg-surface p-6 md:grid-cols-[220px_1fr] md:gap-12 md:p-12">
      <div
        aria-hidden
        className={`${css.smooth} mx-auto w-40 md:w-full ${status === 'over' ? 'opacity-60 grayscale' : ''}`}
      >
        <WasherAndTv />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="font-display text-[56px] font-semibold leading-none tracking-tight md:text-[88px]">
            {left} <span className="text-title tracking-normal">{homeText[lang].app.days}</span>
          </p>
          <span className={`${css.smooth} rounded-pill px-4 py-2 text-label font-semibold ${chip}`}>
            {name}
          </span>
        </div>
        <div aria-hidden className="mt-6 flex h-16 gap-[3px] md:h-20 md:gap-1.5">
          {Array.from({ length: BARS }, (_, i) => (
            <span
              key={i}
              className={`${css.smooth} flex-1 self-end rounded-[3px] ${i < full ? `h-full ${bar}` : 'h-1/3 bg-line'}`}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={DAYS + 1}
          value={gone}
          onChange={(e) => setGone(Number(e.target.value))}
          aria-label={t.drag}
          aria-valuetext={`${day(gone, lang)}, ${said}`}
          className={`${css.range} mt-3 w-full`}
        />
        <div className="flex justify-between gap-4 text-caption text-ink-600">
          <span>{`${t.bought} ${day(0, lang)}`}</span>
          <span className="text-right">{`${t.ends} ${day(DAYS, lang)}`}</span>
        </div>
        <p className="mt-5 min-h-12 text-body-l">{t.note[status]}</p>
      </div>
    </div>
  );
}
