'use client';
import { formatDate, groupIndian } from '@sambhal/shared';
import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import { chartTop, type Metrics, type Numbers, numbers } from './numbers';
import { card, Heading, useAsk, usePanel, Waiting } from './parts';

const MB = 1024 * 1024;

export function Overview() {
  const { t, lang } = usePanel();
  const o = t.overview;
  const { data, failed, reload } = useAsk<{ problems: string[]; metrics: Metrics }>(
    'admin_overview',
  );
  const n = data ? numbers(data.metrics) : null;
  const about = n ? fill(o.from, { date: formatDate(n.day, lang) }) : undefined;
  return (
    <>
      <Heading title={t.views.overview} about={about} />
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data?.problems.length ? (
        <section className="flex gap-3 rounded-lg bg-expiring-50 p-5 text-expiring-700">
          <TriangleAlert size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div className="flex min-w-0 flex-col gap-2">
            <h2 className="text-body-l font-semibold">
              {fill(data.problems.length === 1 ? o.look.one : o.look.other, {
                count: String(data.problems.length),
              })}
            </h2>
            {/* Written by the database, in English */}
            <ul lang="en" className="flex flex-col gap-1 text-body">
              {data.problems.map((p) => (
                <li key={p} className="break-words">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : data ? (
        <p className="flex items-center gap-3 rounded-lg bg-covered-50 p-5 text-body font-semibold text-covered-600">
          <CircleCheck size={20} aria-hidden />
          {o.fine}
        </p>
      ) : null}
      {data && !n ? <p className="text-body text-ink-600">{o.none}</p> : null}
      {n ? <Tiles n={n} /> : null}
    </>
  );
}

function Tiles({ n }: { n: Numbers }) {
  const { t } = usePanel();
  const o = t.overview;
  const get = (name: string) => n.last[name] ?? 0;
  const mb = (name: string) => get(name) / MB;
  const short = (x: number) => String(x >= 100 ? Math.round(x) : Math.round(x * 10) / 10);
  const limits = [
    {
      label: o.database,
      share: mb('database_bytes') / 500,
      used: short(mb('database_bytes')),
      limit: '500 MB',
    },
    {
      label: o.files,
      share: mb('file_bytes') / 10240,
      used: short(mb('file_bytes') / 1024),
      limit: '10 GB',
    },
  ];
  return (
    <>
      <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {(
          [
            [o.people, 'accounts', 'accounts_new'],
            [o.active, 'active_30_days', null],
            [o.things, 'items', 'items_new'],
            [o.bills, 'documents', 'documents_new'],
          ] as const
        ).map(([label, name, fresh]) => (
          <div key={name} className={`${card} flex flex-col gap-3`}>
            <h2 className="text-label font-medium text-ink-600">{label}</h2>
            <div className="flex flex-col gap-1">
              <p className="text-display font-semibold tabular-nums">{groupIndian(get(name))}</p>
              {fresh && n.week(fresh) > 0 ? (
                <p className="text-caption font-semibold tabular-nums text-covered-600">
                  {fill(o.week, { count: groupIndian(n.week(fresh)) })}
                </p>
              ) : null}
            </div>
          </div>
        ))}
      </section>
      <section className="grid gap-4 xl:grid-cols-2">
        <Chart n={n} />
        <div className={`${card} flex flex-col gap-4`}>
          <h2 className="text-body-l font-semibold">{o.limits}</h2>
          {limits.map((l) => (
            <div key={l.label} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3">
                <span className="text-body">{l.label}</span>
                <span className="text-label tabular-nums text-ink-600">
                  {fill(o.of, { used: l.used, limit: l.limit })}
                </span>
              </div>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
                <div
                  className={`h-full rounded-pill ${l.share > 0.8 ? 'bg-expiring-dot' : 'bg-covered-dot'}`}
                  style={{ width: `${Math.min(100, l.share * 100)}%` }}
                />
              </div>
            </div>
          ))}
          {(
            [
              [o.ai, 'ai_calls_month'],
              [o.maps, 'places_calls_month'],
            ] as const
          ).map(([label, name]) => (
            <div key={name} className="flex justify-between gap-3">
              <span className="text-body">{label}</span>
              <span className="text-label tabular-nums text-ink-600">{groupIndian(get(name))}</span>
            </div>
          ))}
        </div>
      </section>
      <section className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <h2 className="text-body-l font-semibold">{o.reminders}</h2>
        <p className="text-body tabular-nums text-ink-600">
          {fill(o.sent, {
            sent: groupIndian(get('reminders_sent')),
            missed: groupIndian(get('reminders_not_sent')),
          })}
        </p>
      </section>
    </>
  );
}

function Chart({ n }: { n: Numbers }) {
  const { t, lang } = usePanel();
  const o = t.overview;
  const [at, setAt] = useState<number | null>(null);
  const days = n.active;
  const top = chartTop(Math.max(...days.map((d) => d.count)));
  const x = (i: number) => (days.length < 2 ? 50 : (i / (days.length - 1)) * 100);
  const y = (count: number) => 100 - (count / top) * 100;
  const short = (day: string) => formatDate(day, lang).replace(/ \d{4}$/, '');
  const shown = at === null ? null : days[at];
  return (
    <figure className={`${card} flex flex-col gap-4`}>
      <figcaption className="flex flex-wrap justify-between gap-2">
        <h2 className="text-body-l font-semibold">{o.chart}</h2>
        <span aria-hidden className="text-label font-semibold tabular-nums text-covered-600">
          {shown
            ? fill(o.chartDay, { date: short(shown.day), count: groupIndian(shown.count) })
            : null}
        </span>
      </figcaption>
      <div className="flex gap-3">
        <div
          aria-hidden
          className="-my-2 flex flex-col justify-between text-right text-caption tabular-nums text-ink-600"
        >
          {[top, top / 2, 0].map((v) => (
            <span key={v}>{groupIndian(v)}</span>
          ))}
        </div>
        <div
          className="relative h-40 flex-1"
          onPointerLeave={() => setAt(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left) / r.width) * (days.length - 1));
            setAt(Math.max(0, Math.min(days.length - 1, i)));
          }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
            className="h-full w-full overflow-visible"
          >
            {[0, 50, 100].map((v) => (
              <line
                key={v}
                x1={0}
                x2={100}
                y1={v}
                y2={v}
                vectorEffect="non-scaling-stroke"
                className="stroke-line"
              />
            ))}
            <polyline
              points={days.map((d, i) => `${x(i)},${y(d.count)}`).join(' ')}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-covered-600"
            />
          </svg>
          {(shown && at !== null) || days.length === 1 ? (
            <span
              aria-hidden
              className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-covered-600 ring-2 ring-surface"
              style={{ left: `${x(at ?? 0)}%`, top: `${y((shown ?? days[0]!).count)}%` }}
            />
          ) : null}
        </div>
      </div>
      <div aria-hidden className="flex justify-between pl-9 text-caption text-ink-600">
        <span>{short(days[0]!.day)}</span>
        {days.length > 1 ? <span>{short(days.at(-1)!.day)}</span> : null}
      </div>
      <ul className="sr-only">
        {days.map((d) => (
          <li key={d.day}>
            {fill(o.chartDay, { date: formatDate(d.day, lang), count: String(d.count) })}
          </li>
        ))}
      </ul>
    </figure>
  );
}
