'use client';
// Who uses Sambhal: totals, trends and shares for a period (admin_users). Never a list of people.
import { formatDate, groupIndian } from '@sambhal/shared';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import {
  chartTop,
  type Growth as Answer,
  type Insight,
  insights,
  joinedBars,
  percent,
  percentText,
  type Period,
} from './numbers';
import { card, Heading, light, PeriodPills, Tile, useAsk, usePanel, Waiting } from './parts';

export function Growth() {
  const { t } = usePanel();
  const [period, setPeriod] = useState<Period>('30d');
  const { data, failed, reload } = useAsk<Answer>('admin_users', { period });
  return (
    <>
      <Heading title={t.views.users} about={t.users.about}>
        <PeriodPills value={period} onChange={setPeriod} />
      </Heading>
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data ? <Numbers g={data} /> : null}
    </>
  );
}

function Numbers({ g }: { g: Answer }) {
  const { t, lang } = usePanel();
  const u = t.users;
  const n = groupIndian;
  const before = (count: number | null) =>
    count === null ? undefined : fill(u.before, { count: n(count) });
  const ofAll = (part: number) => fill(u.share, { percent: percentText(part, g.people) });
  const names: Record<string, string> = u.names;
  const say = (i: Insight) => {
    switch (i.say) {
      case 'none':
        return u.none;
      case 'best':
        return fill(u.best, { date: formatDate(i.day, lang), count: n(i.count) });
      case 'noThing':
        return fill(u.noThing, { count: n(i.count) });
      case 'old':
        return fill(u.old, { percent: String(i.percent), version: i.version });
      default:
        return fill(u[i.say], { count: n(i.count), more: n(i.by), less: n(i.by) });
    }
  };
  const shares = [
    [u.plans, g.plans],
    [u.versions, g.versions],
    [u.platforms, g.platforms],
    [u.languages, g.languages],
    [u.modes, g.modes],
  ] as const;
  return (
    <>
      <section className="grid grid-cols-2 gap-4 xl:grid-cols-3">
        <Tile label={u.people} value={n(g.people)} />
        <Tile label={u.joined} value={n(g.joined)} note={before(g.joined_before)} />
        <Tile label={u.active} value={n(g.active)} note={ofAll(g.active)} />
        <Tile
          label={u.stayed}
          value={g.came ? percentText(g.stayed, g.came) : '–'}
          note={g.came ? fill(u.stayedOf, { part: n(g.stayed), all: n(g.came) }) : u.noneYet}
        />
        <Tile label={u.things} value={n(g.things)} note={before(g.things_before)} />
        <Tile label={u.paying} value={n(g.paying)} note={ofAll(g.paying)} />
      </section>
      <Joined g={g} />
      <section className="grid gap-4 xl:grid-cols-2">
        <div className={`${card} flex flex-col gap-3`}>
          <h2 className="text-body-l font-semibold">{u.stands}</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-ink-600 marker:text-covered-600">
            {insights(g).map((i) => (
              <li key={i.say}>{say(i)}</li>
            ))}
          </ul>
        </div>
        <Shares
          title={u.did}
          about={u.didAbout}
          whole={g.did.all}
          rows={(['thing', 'bill', 'renewal', 'family', 'claim', 'ai'] as const).map((k) => [
            u[k],
            g.did[k],
          ])}
        />
        {shares.map(([title, from]) => {
          const rows = Object.entries(from).sort((a, b) => b[1] - a[1]);
          return (
            <Shares
              key={title}
              title={title}
              whole={rows.reduce((sum, [, count]) => sum + count, 0)}
              rows={rows.map(([k, count]) => [
                names[title === u.plans && k === 'family' ? 'familyPlan' : k] ?? k,
                count,
              ])}
            />
          );
        })}
        <div className={`${card} flex flex-col items-start gap-3`}>
          <h2 className="text-body-l font-semibold">{u.store}</h2>
          <p className="text-body text-ink-600">{u.storeBody}</p>
          <a
            href="https://play.google.com/console"
            target="_blank"
            rel="noreferrer"
            className={light}
          >
            {u.storeOpen}
            <ExternalLink size={16} aria-hidden />
          </a>
        </div>
      </section>
    </>
  );
}

function Shares({
  title,
  about,
  whole,
  rows,
}: {
  title: string;
  about?: string;
  whole: number;
  rows: readonly (readonly [string, number])[];
}) {
  const { t } = usePanel();
  return (
    <div className={`${card} flex flex-col gap-4`}>
      <div>
        <h2 className="text-body-l font-semibold">{title}</h2>
        {about ? <p className="text-label font-normal text-ink-600">{about}</p> : null}
      </div>
      {whole ? (
        <ul className="flex flex-col gap-3">
          {rows.map(([name, count]) => (
            <li key={name} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3">
                <span className="min-w-0 break-words text-body">{name}</span>
                <span className="shrink-0 text-label tabular-nums text-ink-600">
                  {`${groupIndian(count)} · ${percentText(count, whole)}`}
                </span>
              </div>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
                <div
                  className="h-full rounded-pill bg-covered-dot"
                  style={{ width: `${percent(count, whole)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-ink-600">{t.users.nothing}</p>
      )}
    </div>
  );
}

function Joined({ g }: { g: Answer }) {
  const { t, lang } = usePanel();
  const u = t.users;
  const [at, setAt] = useState<number | null>(null);
  const { weeks, bars } = joinedBars(g.days);
  if (bars.length < 2) return null; // today alone: the tile says it
  const top = chartTop(Math.max(1, ...bars.map((b) => b.joined)));
  const short = (day: string) => formatDate(day, lang).replace(/ \d{4}$/, '');
  const shown = at === null ? null : bars[at];
  return (
    <figure className={`${card} flex flex-col gap-4`}>
      <figcaption className="flex flex-wrap justify-between gap-2">
        <h2 className="text-body-l font-semibold">{weeks ? u.chartWeek : u.chart}</h2>
        <span aria-hidden className="text-label font-semibold tabular-nums text-covered-600">
          {shown
            ? fill(u.chartDay, { date: short(shown.day), count: groupIndian(shown.joined) })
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
          aria-hidden
          className="flex h-40 flex-1 items-end gap-0.5 border-b border-line"
          onPointerLeave={() => setAt(null)}
        >
          {bars.map((b, i) => (
            <div
              key={b.day}
              className="flex h-full min-w-0 flex-1 items-end"
              onPointerEnter={() => setAt(i)}
            >
              <div
                className={`w-full rounded-t-[3px] ${at === i ? 'bg-covered-600' : 'bg-covered-dot'}`}
                style={{ height: `${(b.joined / top) * 100}%` }}
              />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="flex justify-between pl-9 text-caption text-ink-600">
        <span>{short(bars[0]!.day)}</span>
        <span>{short(bars.at(-1)!.day)}</span>
      </div>
      <ul className="sr-only">
        {bars.map((b) => (
          <li key={b.day}>
            {fill(u.chartDay, { date: formatDate(b.day, lang), count: String(b.joined) })}
          </li>
        ))}
      </ul>
    </figure>
  );
}
