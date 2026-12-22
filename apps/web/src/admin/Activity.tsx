'use client';
import {
  CircleCheck,
  Download,
  LogIn,
  type LucideIcon,
  Megaphone,
  MessageSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  UserMinus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fill } from '@/text';
import { dayOf, inIndia, timeOf } from './numbers';
import type { AdminText } from './text';
import { card, Heading, light, usePanel, Waiting } from './parts';

interface Row {
  id: number;
  at: string;
  email: string;
  action: string;
  detail: string;
}
const icons: [string, LucideIcon][] = [
  ['log_in', LogIn],
  ['feedback_done', CircleCheck],
  ['feedback', MessageSquare],
  ['waitlist_remove', UserMinus],
  ['waitlist', Download],
  ['release', Smartphone],
  ['notice', Megaphone],
  ['centre', Phone],
  ['warranty', ShieldCheck],
];

/** What was changed, in the reader's language: the database writes it down in English */
export function detailIn(t: AdminText, r: Pick<Row, 'action' | 'detail'>) {
  if (r.action === 'release') {
    const m = /^(android|ios): (\S+), oldest (\S+) \(was (\S+), oldest (\S+)\)$/.exec(r.detail);
    if (!m) return r.detail;
    const [, platform, latest, oldest, wasLatest, wasOldest] = m as unknown as string[];
    return fill(wasLatest === '-' ? t.activity.releaseFirst : t.activity.releaseChange, {
      platform: t.releases[platform as 'android' | 'ios'],
      latest: latest!,
      oldest: oldest!,
      wasLatest: wasLatest!,
      wasOldest: wasOldest!,
    });
  }
  if (r.action.startsWith('warranty')) {
    const [category, ...rest] = r.detail.split(', ');
    return [t.warranties.kinds[category as keyof typeof t.warranties.kinds] ?? category, ...rest]
      .join(', ')
      .replace(/(\d+) months$/, (_, n: string) =>
        fill(n === '1' ? t.activity.months.one : t.activity.months.other, { count: n }),
      );
  }
  return r.detail;
}

export function Activity() {
  const { t, lang, call } = usePanel();
  const a = t.activity;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const read = async (before: number | null) => {
    try {
      const next = await call<Row[]>('admin_activity_list', { before });
      setRows((old) => (before === null ? next : [...(old ?? []), ...next]));
      setMore(next.length === 50);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    void Promise.resolve().then(() => read(null));
    // Once, when the screen opens
  }, []);

  const now = Date.now();
  const today = inIndia(new Date(now))[0];
  const yesterday = inIndia(new Date(now - 86_400_000))[0];
  const days = new Map<string, Row[]>();
  for (const r of rows ?? []) {
    const day = inIndia(r.at)[0];
    days.set(day, [...(days.get(day) ?? []), r]);
  }
  const words = (r: Row) => {
    const did = a.did[r.action as keyof typeof a.did] ?? r.action;
    // A message is written down by its id, which says nothing to anybody
    const detail = r.action.startsWith('feedback')
      ? ''
      : r.action === 'waitlist_download'
        ? fill(r.detail === '1' ? a.people.one : a.people.other, { count: r.detail })
        : detailIn(t, r);
    return [timeOf(r.at, lang), r.email, did, detail].filter(Boolean).join(' · ');
  };
  return (
    <>
      <Heading title={t.views.activity} about={a.about} />
      {!rows || failed ? <Waiting failed={failed} reload={() => read(null)} /> : null}
      {rows?.length === 0 ? <p className="text-body text-ink-600">{a.empty}</p> : null}
      {rows?.length ? (
        <section className={`${card} flex flex-col gap-4`}>
          {[...days].map(([day, list]) => (
            <div key={day}>
              <h2 className="pb-1 text-caption font-semibold text-ink-600">
                {day === today
                  ? a.today
                  : day === yesterday
                    ? a.yesterday
                    : dayOf(list[0]!.at, lang)}
              </h2>
              <ul className="divide-y divide-line">
                {list.map((r) => {
                  const Icon = icons.find(([k]) => r.action.startsWith(k))?.[1] ?? CircleCheck;
                  return (
                    <li key={r.id} className="flex items-start gap-3 py-3 text-body tabular-nums">
                      <Icon size={16} className="mt-0.5 shrink-0 text-ink-600" aria-hidden />
                      <span className="min-w-0 break-words">{words(r)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {more ? (
            <button
              type="button"
              className={`${light} self-start`}
              onClick={() => void read(rows.at(-1)!.id)}
            >
              {a.older}
            </button>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
