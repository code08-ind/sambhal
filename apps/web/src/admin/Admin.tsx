'use client';
// The team's panel (04_SYSTEM_DESIGN.md section 7a; Designs/Admin - ...). One static page; ?view= says
// what is open. Nothing is kept in the browser after the tab closes.
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  ChartColumn,
  Clock,
  IndianRupee,
  LayoutGrid,
  LogOut,
  type LucideIcon,
  Megaphone,
  MessageSquare,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lang } from '@/site';
import { supabase } from '@/supabase';
import { text } from '@/text';
import { Activity } from './Activity';
import { Feedback } from './Feedback';
import { Brand, Gate } from './Gate';
import { Growth } from './Growth';
import { News } from './News';
import { Overview } from './Overview';
import { type Panel, PanelProvider, Refused } from './parts';
import { Releases } from './Releases';
import { Sales } from './Sales';
import { ServiceNumbers } from './ServiceNumbers';
import { adminText } from './text';
import { Waitlist } from './Waitlist';
import { Warranties } from './Warranties';

type View = keyof (typeof adminText)['en']['views'];
const views: readonly (readonly [View, LucideIcon, ComponentType])[] = [
  ['overview', LayoutGrid, Overview],
  ['users', ChartColumn, Growth],
  ['sales', IndianRupee, Sales],
  ['feedback', MessageSquare, Feedback],
  ['waitlist', Users, Waitlist],
  ['releases', Smartphone, Releases],
  ['news', Megaphone, News],
  ['numbers', Phone, ServiceNumbers],
  ['warranties', ShieldCheck, Warranties],
  ['activity', Clock, Activity],
];

export function Admin() {
  const [lang, setLang] = useState<Lang>('en');
  const t = adminText[lang];
  const db = supabase();
  const [session, setSession] = useState<Session | null>(null);
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setInside(false);
    });
    return () => data.subscription.unsubscribe();
  }, [db]);
  // One address for both languages, so the page says itself which it is in
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${t.admin} · ${text[lang].name}`;
  }, [lang, t]);
  const logOut = useCallback(() => {
    // Only here: the same account may be signed in on their phone
    void db?.auth.signOut({ scope: 'local' });
  }, [db]);
  const locked = useCallback(() => setInside(false), []);

  const other = lang === 'en' ? 'hi' : 'en';
  const language = (
    <button
      type="button"
      lang={other}
      onClick={() => setLang(other)}
      className="min-h-11 text-left text-label font-semibold text-ink-600"
    >
      {other === 'hi' ? 'हिंदी' : 'English'}
    </button>
  );
  if (!db) return <main className="p-8 text-body">{t.gate.off}</main>;
  if (!session || !inside) {
    return (
      <Gate
        key={session?.user.id ?? ''}
        db={db}
        session={session}
        t={t}
        lang={lang}
        name={text[lang].name}
        onIn={() => setInside(true)}
        onLogOut={logOut}
        language={language}
      />
    );
  }
  return (
    <Inside
      db={db}
      lang={lang}
      email={session.user.email ?? session.user.phone ?? ''}
      language={language}
      onLogOut={logOut}
      onLocked={locked}
    />
  );
}

function Inside({
  db,
  lang,
  email,
  language,
  onLogOut,
  onLocked,
}: {
  db: SupabaseClient;
  lang: Lang;
  email: string;
  language: React.ReactNode;
  onLogOut: () => void;
  onLocked: () => void;
}) {
  const t = adminText[lang];
  const asked = useSearchParams().get('view');
  const [view, , Screen] = views.find(([v]) => v === asked) ?? views[0]!;
  const [waiting, setWaiting] = useState(0);
  const [said, setSaid] = useState<string | null>(null);

  const call = useCallback(
    async <T,>(fn: string, args?: object): Promise<T> => {
      const { data, error } = await db.rpc(fn, args);
      if (error) {
        // The code is older than 12 hours, or they were taken off the team
        if (error.code === '42501') onLocked();
        throw new Refused(error.code, error.message);
      }
      return data as T;
    },
    [db, onLocked],
  );
  // The number beside Feedback, again whenever they go somewhere or finish something
  const count = useCallback(() => {
    void call<{ total: number }[]>('admin_feedback', { show: 'new', skip: 0 })
      .then((rows) => setWaiting(rows[0]?.total ?? 0))
      .catch(() => undefined);
  }, [call]);
  useEffect(count, [count, view]);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback(
    (what: string) => {
      setSaid(what);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setSaid(null), 4000);
      count();
    },
    [count],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  const panel = useMemo<Panel>(() => ({ db, t, lang, call, say }), [db, t, lang, call, say]);

  // Keyboards and screen readers start at the new screen's title
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) document.getElementById('admin-title')?.focus({ preventScroll: true });
    first.current = false;
    // On a phone the menu scrolls sideways: bring the open one into it
    const menu = document.getElementById('admin-menu');
    const on = menu?.querySelector<HTMLElement>('[aria-current]');
    if (menu && on) menu.scrollLeft = on.offsetLeft - menu.offsetLeft - 20;
  }, [view]);

  return (
    <PanelProvider value={panel}>
      <div className="flex flex-1 flex-col lg:flex-row">
        <aside className="flex shrink-0 flex-col justify-between gap-4 border-b border-line bg-surface p-5 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:overflow-y-auto lg:border-b-0 lg:border-r">
          <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
            <div className="lg:px-2">
              <Brand t={t} name={text[lang].name} />
            </div>
            <nav
              id="admin-menu"
              aria-label={t.menu}
              className="-mx-5 flex gap-1 overflow-x-auto px-5 lg:mx-0 lg:flex-col lg:px-0"
            >
              {views.map(([v, Icon]) => (
                <a
                  key={v}
                  href={`?view=${v}`}
                  aria-current={v === view ? 'page' : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    // Without loading the page, or they would have to log in again
                    e.preventDefault();
                    window.history.pushState(null, '', `?view=${v}`);
                    window.scrollTo(0, 0);
                  }}
                  className={`flex min-h-11 shrink-0 items-center gap-3 rounded-sm px-3 text-label font-medium ${
                    v === view ? 'bg-covered-50 text-covered-600' : 'text-ink-600'
                  }`}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden />
                  {t.views[v]}
                  {v === 'feedback' && waiting > 0 ? (
                    <span
                      className={`ml-auto rounded-pill px-2 py-0.5 text-caption font-semibold tabular-nums text-covered-600 ${
                        v === view ? 'bg-surface' : 'bg-covered-50'
                      }`}
                    >
                      {waiting}
                    </span>
                  ) : null}
                </a>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 border-line lg:flex-col lg:items-stretch lg:border-t lg:px-2 lg:pt-4">
            <span className="break-all text-label text-ink-600 max-lg:hidden">{email}</span>
            {language}
            <button
              type="button"
              onClick={onLogOut}
              className="flex min-h-11 items-center gap-2 text-label font-semibold text-ink-600"
            >
              <LogOut size={16} aria-hidden />
              {t.logOut}
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 p-5 lg:px-10 lg:py-8">
          <div className="flex max-w-[1120px] flex-col gap-6">
            <Screen key={view} />
          </div>
        </main>
      </div>
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center"
      >
        {said ? (
          <p className="rounded-pill bg-primary px-5 py-3 text-label font-semibold text-on-primary shadow-2">
            {said}
          </p>
        ) : null}
      </div>
    </PanelProvider>
  );
}
