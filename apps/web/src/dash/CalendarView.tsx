'use client';
// Calendar (Designs/Calendar, for a wider screen): the month with a dot on each day something ends or
// is due, the chosen day beside it, or a list of what is ahead (FR-ORG-3).
import {
  addMonths,
  daysBetween,
  formatDate,
  monthGrid,
  repeatText,
  type Urgency,
  urgencyOf,
} from '@sambhal/shared';
import {
  CalendarClock,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { text } from '@/text';
import type { Item, RenewalRow } from './data';
import { calendarFile } from './exportIcs';
import type { Ui } from './parts';

interface Entry {
  key: string;
  date: string;
  urgency: Urgency;
  title: string;
  sub: string;
  icon: typeof ShieldCheck;
  /** Renewals are only looked at here; things open */
  item: string | null;
}

const dot: Record<Urgency, string> = {
  urgent: 'bg-expired-dot',
  past: 'bg-expired-dot',
  soon: 'bg-expiring-dot',
  later: 'bg-covered-dot',
};
const chip: Record<Urgency, string> = {
  urgent: 'bg-expired-50 text-expired-700',
  past: 'bg-expired-50 text-expired-700',
  soon: 'bg-expiring-50 text-expiring-700',
  later: 'bg-covered-50 text-covered-600',
};
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const weekday = (d: string) => WEEK[(new Date(`${d}T12:00:00`).getDay() + 6) % 7]!;

/** As the app's agenda: every end of cover of a thing in use, and every renewal not finished */
export function entriesOf(
  items: readonly Item[],
  renewals: readonly RenewalRow[],
  { t, today }: Pick<Ui, 't' | 'today'>,
): Entry[] {
  const out: Entry[] = [];
  for (const i of items) {
    if (i.inactive) continue;
    for (const c of i.coverages) {
      const back = c.kind === 'return_window';
      const left = daysBetween(today, c.ends_on);
      out.push({
        key: `c:${c.id}`,
        date: c.ends_on,
        urgency: urgencyOf(left),
        title: back ? t('calendar.returnCloses') : t('calendar.warrantyEnds', { name: i.name }),
        sub: back
          ? i.name
          : [i.store_name, left > 0 ? t('calendar.daysLeft', { count: left }) : null]
              .filter(Boolean)
              .join(' · '),
        icon: ShieldCheck,
        item: i.id,
      });
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const r of renewals) {
    const item = r.item_id ? byId.get(r.item_id) : undefined;
    if (item?.inactive || (!r.repeat_unit && r.last_done_on)) continue;
    const left = daysBetween(today, r.due_on);
    const repeat =
      r.repeat_unit && r.repeat_every ? { unit: r.repeat_unit, every: r.repeat_every } : null;
    out.push({
      key: `r:${r.id}`,
      date: r.due_on,
      // A late renewal still needs doing: as urgent as one due today
      urgency: left < 0 ? 'urgent' : urgencyOf(left),
      title: t('calendar.renewal', { title: r.title }),
      sub: [item?.name, r.provider, repeat && repeatText(repeat, t)].filter(Boolean).join(' · '),
      icon: RefreshCw,
      item: null,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

function byDate(list: readonly Entry[]) {
  const m = new Map<string, Entry[]>();
  for (const e of list) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  return m;
}
const order: Urgency[] = ['urgent', 'past', 'soon', 'later'];

export function CalendarView({
  items,
  renewals,
  onOpen,
  ui,
}: {
  items: readonly Item[];
  renewals: readonly RenewalRow[];
  onOpen: (item: string) => void;
  ui: Ui;
}) {
  const { t, lang, today } = ui;
  const [view, setView] = useState<'month' | 'list'>('month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const entries = useMemo(
    () => entriesOf(items, renewals, { t, today }),
    [items, renewals, t, today],
  );
  const days = useMemo(() => byDate(entries), [entries]);
  const short = (d: string) => {
    const parts = formatDate(d, lang).split(' ');
    return parts.slice(0, d.slice(0, 4) === today.slice(0, 4) ? 2 : 3).join(' ');
  };
  const show = (m: string) => {
    setMonth(m);
    setDay(
      m === today.slice(0, 7)
        ? today
        : (entries.find((e) => e.date.startsWith(m))?.date ?? `${m}-01`),
    );
  };
  const heading = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
    numberingSystem: 'latn',
  }).format(new Date(`${month}-01T12:00:00`));

  const row = (e: Entry) => {
    const Icon = e.icon;
    const inside = (
      <>
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-pill ${chip[e.urgency]}`}
        >
          <Icon size={20} strokeWidth={1.75} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">
          <span className="text-body font-semibold">{e.title}</span>
          {e.sub ? <span className="text-label font-normal text-ink-600">{e.sub}</span> : null}
        </span>
        <span
          className={`shrink-0 rounded-pill px-3 py-1 text-caption font-semibold ${chip[e.urgency]}`}
        >
          {e.date === today ? t('calendar.today') : short(e.date)}
        </span>
      </>
    );
    const box =
      'flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-4 text-left';
    return (
      <li key={e.key}>
        {e.item ? (
          <button
            type="button"
            onClick={() => onOpen(e.item!)}
            className={`${box} hover:bg-surface-2`}
          >
            {inside}
          </button>
        ) : (
          <div className={box}>{inside}</div>
        )}
      </li>
    );
  };
  const round = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-surface-2';
  const ofDay = days.get(day) ?? [];
  const ahead = [...byDate(entries.filter((e) => e.date >= today))];

  const words = text[lang].dash.pages;
  const save = () => {
    const file = calendarFile(
      ahead.flatMap(([, list]) => list),
      new Date(),
    );
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sambhal.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t('calendar.view')}
          className="flex self-start rounded-pill border border-line bg-surface p-1"
        >
          {(['month', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`min-h-11 min-w-28 rounded-pill px-5 text-label font-semibold ${view === v ? 'bg-primary text-on-primary' : 'text-ink-600'}`}
            >
              {t(`calendar.${v}`)}
            </button>
          ))}
        </div>
        {ahead.length ? (
          <button
            type="button"
            onClick={save}
            title={words.saveCalendarHint}
            className="flex min-h-11 items-center gap-2 rounded-pill border border-line bg-surface px-5 text-label font-semibold"
          >
            <CalendarPlus size={18} aria-hidden />
            {words.saveCalendar}
          </button>
        ) : null}
      </div>
      {view === 'month' ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <section className="rounded-lg border border-line bg-surface p-4 shadow-1 sm:p-6 dark:shadow-none">
            <div className="flex flex-wrap items-center gap-2 pb-3">
              <h2 aria-live="polite" className="flex-1 text-headline font-semibold">
                {heading}
              </h2>
              {month === today.slice(0, 7) ? null : (
                <button
                  type="button"
                  onClick={() => show(today.slice(0, 7))}
                  className="min-h-11 rounded-pill bg-surface-2 px-4 text-label font-semibold"
                >
                  {t('calendar.thisMonth')}
                </button>
              )}
              <button
                type="button"
                aria-label={t('calendar.prev')}
                onClick={() => show(addMonths(`${month}-01`, -1).slice(0, 7))}
                className={round}
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={t('calendar.next')}
                onClick={() => show(addMonths(`${month}-01`, 1).slice(0, 7))}
                className={round}
              >
                <ChevronRight size={20} aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center">
              {WEEK.map((d) => (
                <span key={d} aria-hidden className="py-2 text-caption text-ink-600">
                  {t(`calendar.week.${d}`)}
                </span>
              ))}
              {monthGrid(month).map((d, n) => {
                if (!d) return <span key={`pad-${n}`} />;
                const list = days.get(d) ?? [];
                const u = order.find((o) => list.some((e) => e.urgency === o));
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={d === day}
                    aria-current={d === today ? 'date' : undefined}
                    aria-label={t('calendar.dayA11y', {
                      date: formatDate(d, lang),
                      count: list.length,
                    })}
                    onClick={() => setDay(d)}
                    className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md hover:bg-surface-2"
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-pill text-body tabular-nums ${d === day ? 'bg-primary text-on-primary' : d === today ? 'bg-covered-50 font-semibold text-covered-600' : ''}`}
                    >
                      {Number(d.slice(8))}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-pill ${u ? dot[u] : ''}`} />
                  </button>
                );
              })}
            </div>
          </section>
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-headline font-semibold">
                {t('calendar.dueOn', { date: short(day) })}
              </h2>
              <p className="shrink-0 text-label text-ink-600">
                {t('calendar.count', { count: ofDay.length })}
              </p>
            </div>
            {ofDay.length ? (
              <ul className="flex flex-col gap-3">{ofDay.map(row)}</ul>
            ) : (
              <p className="text-body text-ink-600">
                {t('calendar.nothingOn', { date: formatDate(day, lang) })}
              </p>
            )}
            <p className="text-label font-normal text-ink-600">
              {text[lang].dash.pages.renewalsInApp}
            </p>
          </section>
        </div>
      ) : ahead.length ? (
        <div className="flex max-w-[760px] flex-col gap-6">
          {ahead.map(([date, list]) => {
            const name = `${t(`calendar.day.${weekday(date)}`)} ${short(date)}`;
            return (
              <section key={date} className="flex flex-col gap-3">
                <h2 className="text-body-l font-semibold">
                  {date === today ? t('calendar.todayPrefix', { date: name }) : name}
                </h2>
                <ul className="flex flex-col gap-3">{list.map(row)}</ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="m-auto flex max-w-[420px] flex-col items-center gap-4 py-16 text-center text-ink-600">
          <CalendarClock size={32} aria-hidden />
          <p className="text-body">{t('calendar.empty')}</p>
        </div>
      )}
    </div>
  );
}
