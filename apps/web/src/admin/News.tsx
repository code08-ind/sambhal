'use client';
import { Info, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import { dayOf, fromBox, timeOf, toBox } from './numbers';
import {
  Ask,
  box,
  card,
  Chip,
  dark,
  Heading,
  Labelled,
  light,
  Pills,
  Problem,
  Refused,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

type Kind = 'problem' | 'policy' | 'news';
type LinkTo = '' | 'privacy' | 'terms';
interface Notice {
  id: string;
  kind: Kind;
  title_en: string;
  title_hi: string;
  starts_at: string;
  ends_at: string;
}
const DAY = 86_400_000;
const empty = () => ({
  kind: 'problem' as Kind,
  title_en: '',
  title_hi: '',
  body_en: '',
  body_hi: '',
  page: '' as LinkTo,
  starts: toBox(new Date()),
  ends: toBox(new Date(Date.now() + DAY)),
});

export function News() {
  const { t, lang, call, say } = usePanel();
  const n = t.news;
  const { data, failed, reload } = useAsk<Notice[]>('admin_notices');
  const [v, setV] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState<Notice | null>(null);
  const set = (k: 'title_en' | 'title_hi' | 'body_en' | 'body_hi' | 'starts' | 'ends') => ({
    id: `news-${k}`,
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }),
    className: box,
  });

  const show = async () => {
    setError(null);
    if (!v.title_en.trim() || !v.title_hi.trim()) return setError(n.needBoth);
    const starts_at = fromBox(v.starts);
    const ends_at = fromBox(v.ends);
    if (!starts_at || !ends_at || ends_at <= starts_at || Date.parse(ends_at) <= Date.now())
      return setError(n.badDates);
    setBusy(true);
    try {
      const { starts: _s, ends: _e, ...rest } = v;
      await call('admin_notice_add', { ...rest, starts_at, ends_at });
      setV(empty());
      say(t.saved);
      await reload();
    } catch (e) {
      setError(e instanceof Refused && e.code === '23514' ? n.needBoth : t.failed);
    }
    setBusy(false);
  };
  const state = (x: Notice) => {
    const now = Date.now();
    if (Date.parse(x.ends_at) <= now) return 'ended';
    return Date.parse(x.starts_at) > now ? 'later' : 'on';
  };
  return (
    <>
      <Heading title={t.views.news} about={n.about} />
      <div className="grid items-start gap-4 grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void show();
          }}
          className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6"
        >
          <Pills
            label={t.views.news}
            value={v.kind}
            onChange={(kind) => setV({ ...v, kind })}
            options={(['problem', 'policy', 'news'] as const).map((k) => [k, n[k]])}
          />
          <Labelled id="news-title_en" label={n.titleEn}>
            <input {...set('title_en')} maxLength={120} />
          </Labelled>
          <Labelled id="news-title_hi" label={n.titleHi}>
            <input {...set('title_hi')} lang="hi" maxLength={120} />
          </Labelled>
          <Labelled id="news-body_en" label={n.bodyEn}>
            <textarea {...set('body_en')} rows={2} maxLength={1000} />
          </Labelled>
          <Labelled id="news-body_hi" label={n.bodyHi}>
            <textarea {...set('body_hi')} lang="hi" rows={2} maxLength={1000} />
          </Labelled>
          <div className="flex flex-col gap-1">
            <span aria-hidden className="text-caption font-semibold text-ink-600">
              {n.link}
            </span>
            <Pills
              label={n.link}
              value={v.page}
              onChange={(page) => setV({ ...v, page })}
              options={[
                ['', n.nothing],
                ['privacy', n.privacy],
                ['terms', n.terms],
              ]}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Labelled id="news-starts" label={n.starts}>
              <input type="datetime-local" {...set('starts')} />
            </Labelled>
            <Labelled id="news-ends" label={n.ends}>
              <input type="datetime-local" {...set('ends')} />
            </Labelled>
          </div>
          {error ? <Problem>{error}</Problem> : null}
          <button type="submit" disabled={busy} className={`${dark} self-start`}>
            {n.show}
          </button>
        </form>
        <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
          <h2 className="text-body-l font-semibold">{n.looks}</h2>
          {(['en', 'hi'] as const).map((l) => (
            <Preview
              key={l}
              lang={l}
              problem={v.kind === 'problem'}
              title={v[`title_${l}`] || n[l === 'en' ? 'titleEn' : 'titleHi']}
              body={v[`body_${l}`]}
              more={v.page !== ''}
            />
          ))}
        </section>
      </div>
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className="text-body-l font-semibold">{n.earlier}</h2>
        {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
        {data?.length === 0 ? <p className="text-body text-ink-600">{n.empty}</p> : null}
        <ul className="divide-y divide-line">
          {data?.map((x) => {
            const is = state(x);
            const when = (at: string) =>
              is === 'ended' ? dayOf(at, lang) : `${dayOf(at, lang)}, ${timeOf(at, lang)}`;
            return (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-words text-body">
                  {[
                    n[x.kind],
                    lang === 'hi' ? x.title_hi : x.title_en,
                    fill(n.range, { from: when(x.starts_at), to: when(x.ends_at) }),
                  ].join(' · ')}
                </span>
                <span className="flex items-center gap-3">
                  <Chip tone={is === 'on' ? 'green' : is === 'later' ? 'amber' : 'grey'}>
                    {n[is]}
                  </Chip>
                  {is !== 'ended' ? (
                    <button type="button" className={light} onClick={() => setEnding(x)}>
                      {n.end}
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {ending ? (
        <Ask
          title={n.endAsk}
          body={lang === 'hi' ? ending.title_hi : ending.title_en}
          yes={n.end}
          onClose={() => setEnding(null)}
          onYes={async () => {
            await call('admin_notice_end', { id: ending.id });
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

/** As the app draws it (apps/mobile NoticeCard.tsx) */
function Preview({
  lang,
  problem,
  title,
  body,
  more,
}: {
  lang: 'en' | 'hi';
  problem: boolean;
  title: string;
  body: string;
  more: boolean;
}) {
  const { t } = usePanel();
  const Icon = problem ? TriangleAlert : Info;
  return (
    <div
      lang={lang}
      className={`flex gap-3 rounded-md p-4 ${problem ? 'bg-expiring-50 text-expiring-700' : 'border border-line bg-surface'}`}
    >
      <Icon
        size={20}
        className={`mt-0.5 shrink-0 ${problem ? '' : 'text-brand-700'}`}
        aria-hidden
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="break-words text-body-l font-semibold">{title}</p>
        {body ? (
          <p
            className={`whitespace-pre-wrap break-words text-body ${problem ? '' : 'text-ink-600'}`}
          >
            {body}
          </p>
        ) : null}
        <p className="flex justify-end gap-4 text-label font-semibold">
          {more ? <span>{t.news.more[lang]}</span> : null}
          <span>{t.news.ok[lang]}</span>
        </p>
      </div>
    </div>
  );
}
