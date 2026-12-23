'use client';
import { Phone as Call, Refrigerator } from 'lucide-react';
import { useState } from 'react';
import type { Lang } from '@/site';
import { homeText } from '@/homeText';
import css from './home.module.css';

/** The same fridge in the standard app and in Simple Mode */
export function SimpleMode({ lang }: { lang: Lang }) {
  const t = homeText[lang].simple;
  const [on, setOn] = useState(false);
  return (
    <div className="grid items-center gap-8 overflow-hidden rounded-lg border border-line bg-surface p-6 md:grid-cols-2 md:p-10">
      <div className="flex flex-col items-start gap-4">
        <h3 className="font-display text-[32px] font-semibold leading-tight">{t.title}</h3>
        <p className="max-w-[420px] text-body text-ink-600">{t.body}</p>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => setOn(!on)}
          className="mt-2 flex min-h-14 items-center gap-4 rounded-pill border border-line bg-surface-2 py-2 pl-6 pr-3 text-body font-semibold"
        >
          {t.toggle}
          <span
            className={`${css.smooth} flex h-9 w-16 rounded-pill p-1 ${on ? 'bg-brand-start' : 'bg-line-strong'}`}
          >
            <span
              className={`${css.smooth} h-7 w-7 rounded-pill bg-white ${on ? 'translate-x-7' : ''}`}
            />
          </span>
        </button>
      </div>
      <div className="flex min-h-[290px] items-center rounded-md bg-surface-2 p-4 md:p-6">
        <div
          className={`${css.smooth} w-full rounded-lg bg-surface shadow-1 ${on ? 'p-7' : 'p-4'}`}
        >
          <div className="flex items-center gap-4">
            <span
              className={`${css.smooth} flex shrink-0 items-center justify-center rounded-md bg-surface-2 ${on ? 'h-20 w-20' : 'h-11 w-11'}`}
            >
              <Refrigerator size={on ? 44 : 22} aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col">
              <span
                className={`${css.smooth} font-semibold leading-tight ${on ? 'text-[34px]' : 'text-body'}`}
              >
                {on ? t.fridge : t.fridgeFull}
              </span>
              <span
                className={`${css.smooth} font-semibold leading-snug text-expiring-700 ${on ? 'text-title' : 'text-caption'}`}
              >
                {t.left}
              </span>
              {on ? null : <span className="text-caption text-ink-600">{t.detail}</span>}
            </span>
          </div>
          {on ? (
            <span className="mt-6 flex min-h-16 items-center justify-center gap-3 rounded-pill bg-brand-start px-4 text-headline font-semibold text-white">
              <Call size={24} aria-hidden /> {t.call}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
