'use client';
// A thing somebody shared by link (/s/TOKEN; public/_redirects; FR-SHR-3). Anyone may open it. The
// server sends only what the owner chose (shared_item, *_share_links.sql).
import {
  asCategory,
  claimCoverageOf,
  coverageNow,
  coverageTitle,
  formatDate,
  formatMoney,
  localToday,
  warrantyLeft,
} from '@sambhal/shared';
import { Link2Off, ShieldCheck, WifiOff } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { ItemIcon } from '@/dash/parts';
import { type SharedWords, translator } from '@/dash/words';
import { href, type Lang, site } from '@/site';
import { supabase } from '@/supabase';
import { text } from '@/text';
import { LanguageSwitch } from './LanguageSwitch';
import { Logo, SkipLink } from './Shell';

interface Shared {
  name: string;
  category: string;
  model: string | null;
  store_name: string | null;
  purchase_date: string | null;
  price_paise: number | null;
  serial_no: string | null;
  expires_at: string;
  coverages: { kind: string; part_name: string | null; starts_on: string; ends_on: string }[];
  services: {
    happened_on: string;
    summary: string;
    provider: string | null;
    under_warranty: boolean;
  }[];
}
type Seen = { is: 'loading' | 'ended' | 'failed' } | { is: 'open'; item: Shared };

async function open(): Promise<Seen> {
  // The address bar keeps /s/TOKEN; Next sees /s
  const token = /\/s\/([^/]+)\/?$/.exec(window.location.pathname)?.[1];
  if (!token) return { is: 'ended' };
  const db = supabase();
  if (!db) return { is: 'failed' };
  const { data, error } = await db.rpc('shared_item', { token });
  if (error) return { is: 'failed' };
  return data ? { is: 'open', item: data as Shared } : { is: 'ended' };
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <div className="min-w-32 flex-1 rounded-md bg-surface-2 p-4">
      <dt className="text-caption text-ink-600">{label}</dt>
      <dd className="pt-1 text-body font-semibold tabular-nums">{value}</dd>
      {sub ? <dd className="text-caption text-ink-600">{sub}</dd> : null}
    </div>
  );
}

function Message({
  icon,
  title,
  body,
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
        {icon}
      </span>
      <h1 className="page-title font-semibold">{title}</h1>
      <p className="max-w-[420px] text-body-l text-ink-600">{body}</p>
      {children}
    </div>
  );
}
const outline =
  'flex min-h-12 items-center rounded-pill border border-line bg-surface px-6 text-label font-semibold';

function Thing({ item, lang, words }: { item: Shared; lang: Lang; words: SharedWords }) {
  const s = text[lang].shared;
  const t = translator(words, lang);
  const today = localToday();
  const covers = item.coverages.map((c) => coverageNow(c, today));
  const { coverage, live } = claimCoverageOf(covers);
  const others = covers.filter((c) => c !== coverage && c.status !== 'expired');
  const day = (d: string) => formatDate(d, lang);
  const report = `mailto:${site.contact}?subject=${encodeURIComponent(s.reportSubject)}`;
  return (
    <>
      <article className="flex flex-col gap-6 rounded-lg border border-line bg-surface p-5 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="rounded-md bg-surface-2 p-2">
            <ItemIcon name={item.name} category={asCategory(item.category)} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-[32px] font-semibold leading-tight">{item.name}</h1>
            {item.model ? (
              <p className="break-words text-body text-ink-600">
                {t('claim.modelLine', { model: item.model })}
              </p>
            ) : null}
            {coverage && live ? (
              <p className="mt-3 inline-block rounded-pill bg-covered-50 px-3 py-1 text-caption font-semibold text-covered-600">
                {warrantyLeft(coverage, today, t, true)}
              </p>
            ) : null}
          </div>
        </div>
        <dl className="flex flex-wrap gap-3">
          {item.purchase_date || item.store_name ? (
            <Fact
              label={t('handover.bought')}
              value={item.purchase_date ? day(item.purchase_date) : item.store_name!}
              sub={item.purchase_date ? item.store_name : null}
            />
          ) : null}
          <Fact
            label={t('handover.warrantyUntil')}
            value={coverage ? day(coverage.ends_on) : t('handover.none')}
            sub={coverage ? t(live ? 'handover.active' : 'handover.ended') : null}
          />
          {item.price_paise !== null ? (
            <Fact label={t('handover.price')} value={formatMoney(item.price_paise)} />
          ) : null}
          {item.serial_no ? <Fact label={t('claim.serial')} value={item.serial_no} /> : null}
          {others.map((c, n) => (
            <Fact
              key={n}
              label={t('handover.alsoCovered')}
              value={coverageTitle(c, t)}
              sub={t('handover.until', { date: day(c.ends_on) })}
            />
          ))}
        </dl>
        {item.services.length ? (
          <section className="flex flex-col gap-3 border-t border-line pt-6">
            <h2 className="text-headline font-semibold">{t('service.title')}</h2>
            <ul className="flex flex-col gap-3">
              {item.services.map((e, n) => (
                <li key={n} className="break-words text-body">
                  <span className="font-semibold">{e.summary}</span>
                  <span className="block text-caption text-ink-600">
                    {[
                      day(e.happened_on),
                      e.provider,
                      e.under_warranty ? t('service.underWarranty') : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <p className="flex items-start gap-3 border-t border-line pt-6 text-body text-ink-600">
          <ShieldCheck size={20} className="mt-0.5 shrink-0" aria-hidden />
          {s.byOwner}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-6 text-caption text-ink-600">
          <p>{s.until.replace('{date}', day(localToday(new Date(item.expires_at))))}</p>
          <a href={report} className="flex min-h-11 items-center underline">
            {s.report}
          </a>
        </div>
      </article>
      <aside className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-brand-50 p-5">
        <p className="text-body font-semibold text-brand-700">{s.strip}</p>
        <a
          href={`${href(lang, '')}#get-app`}
          className="flex min-h-12 items-center rounded-pill bg-primary px-6 text-label font-semibold text-on-primary"
        >
          {s.getApp}
        </a>
      </aside>
    </>
  );
}

export function SharedItem({ lang, words }: { lang: Lang; words: SharedWords }) {
  const t = text[lang];
  const s = t.shared;
  const path = usePathname();
  const [seen, setSeen] = useState<Seen>({ is: 'loading' });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let here = true;
    void open()
      .catch((): Seen => ({ is: 'failed' }))
      .then((r) => here && setSeen(r));
    return () => {
      here = false;
    };
  }, [path, tries]);

  return (
    <>
      <SkipLink lang={lang} />
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-4 px-5 py-3">
          <a href={href(lang, '')} className="flex min-h-12 items-center">
            <Logo lang={lang} />
          </a>
          <LanguageSwitch lang={lang} label={t.language} />
        </div>
      </header>
      <main
        id="main"
        aria-busy={seen.is === 'loading'}
        className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-4 px-5 py-8 md:py-12"
      >
        {seen.is === 'open' ? (
          <Thing item={seen.item} lang={lang} words={words} />
        ) : seen.is === 'loading' ? (
          <p role="status" className="py-16 text-center text-body-l text-ink-600">
            {s.loading}
          </p>
        ) : seen.is === 'ended' ? (
          <Message icon={<Link2Off size={32} aria-hidden />} title={s.endedTitle} body={s.ended}>
            <a href={href(lang, '')} className={outline}>
              {s.whatIs}
            </a>
          </Message>
        ) : (
          <Message icon={<WifiOff size={32} aria-hidden />} title={s.failedTitle} body={s.failed}>
            <button
              type="button"
              className={outline}
              onClick={() => {
                setSeen({ is: 'loading' });
                setTries(tries + 1);
              }}
            >
              {s.again}
            </button>
          </Message>
        )}
      </main>
    </>
  );
}
