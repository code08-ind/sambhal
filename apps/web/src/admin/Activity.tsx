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
        : r.detail;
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
