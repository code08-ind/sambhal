'use client';
// The web dashboard (FR-WEB-2 to 5; Designs/Web - Items, Add item, Log in, Get the app). One static
// page that signs in and reads in the browser; ?view= and ?item= say what is open.
import { Loader } from '@/components/Loader';
import { localToday } from '@sambhal/shared';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  ArrowLeft,
  CalendarDays,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  Search,
  Settings,
  Smartphone,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeLogIn } from '@/components/CodeLogIn';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { Logo, SkipLink } from '@/components/Shell';
import { DocsSearch } from '@/components/DocsSearch';
import { ThemeSwitch } from '@/components/ThemeSwitch';
import { Dashboard as Window } from '@/components/home/Dashboard';
import { Stores } from '@/components/Stores';
import type { AuthProblem } from '@/auth';
import { backFromGoogle, finishGoogle } from '@/google';
import { href, type Lang } from '@/site';
import { text } from '@/text';
import { CalendarView } from './CalendarView';
import { ClaimKit } from './ClaimKit';
import { FamilyView } from './FamilyView';
import { SettingsView } from './SettingsView';
import { filesOn, type FileProblem, sendBill } from './files';
import { client, type Data, load, logOut, push, type SaveProblem, toItems } from './data';
import { follow } from './live';
import { ItemForm } from './ItemForm';
import { keepName, keptName } from './keys';
import { ItemPanel } from './ItemPanel';
import { ItemsView } from './ItemsView';
import { type PageWords, translator } from './words';

type View = 'items' | 'new' | 'edit' | 'claim' | 'app' | 'calendar' | 'family' | 'settings';
/** Pages of their own in the menu: no item is open in them */
const PAGES: readonly View[] = ['calendar', 'family', 'settings', 'app'];

/** Changes what is open without loading a page; Next keeps useSearchParams in step */
function go(view: View, item?: string) {
  const q = new URLSearchParams();
  if (view !== 'items') q.set('view', view);
  if (item) q.set('item', item);
  window.history.pushState(null, '', `${window.location.pathname}${q.size ? `?${q}` : ''}`);
  window.scrollTo(0, 0);
}

export function Dashboard({ lang, words }: { lang: Lang; words: PageWords }) {
  const t = text[lang];
  const db = client();
  // undefined until the browser has been asked
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);
  // Back from Google. The code works once: out of the address first, so a reload doesn't try it again
  const [google, setGoogle] = useState<{ busy: boolean; problem: AuthProblem | null }>({
    busy: false,
    problem: null,
  });
  useEffect(() => {
    const back = db && backFromGoogle(window.location.search);
    if (!back) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (!('code' in back)) return setGoogle({ busy: false, problem: back.problem });
    setGoogle({ busy: true, problem: null });
    void finishGoogle(db, back)
      .catch((): AuthProblem => 'failed')
      .then((problem) => setGoogle({ busy: false, problem }));
  }, [db]);

  if (db && (session === undefined || google.busy)) {
    return <Loader label={t.dash.loading} className="min-h-screen" />;
  }
  if (db && session) {
    return <SignedIn key={session.user.id} db={db} user={session.user} lang={lang} words={words} />;
  }
  return (
    <>
      <SkipLink lang={lang} />
      <div className="grid flex-1 lg:grid-cols-2">
        <div className="relative hidden flex-col gap-14 overflow-hidden bg-gradient-to-br from-brand-start to-brand-end p-12 text-white lg:flex">
          <Link href={href(lang, '')} className="self-start">
            <Logo lang={lang} />
          </Link>
          <div className="flex max-w-[480px] flex-col gap-4">
            <p className="section-title font-display font-semibold">{t.dash.welcome}</p>
            <p className="text-body-l font-normal">{t.dash.welcomeBody}</p>
          </div>
          {/* The window runs off the edge */}
          <div className="h-[520px] w-[740px]">
            <Window lang={lang} step={1} />
          </div>
        </div>
        <main id="main" className="glow flex flex-col gap-8 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={href(lang, '')} className="lg:invisible">
              <Logo lang={lang} />
            </Link>
            <div className="flex items-center gap-1 min-[360px]:gap-2">
              <DocsSearch lang={lang} keys />
              <ThemeSwitch lang={lang} />
              <LanguageSwitch lang={lang} label={t.language} />
            </div>
          </div>
          <div className="m-auto flex w-full max-w-[440px] flex-col gap-5 rounded-lg border border-line bg-surface p-6 shadow-1 sm:p-8">
            <h1 className="sr-only">{t.dash.logInTitle}</h1>
            {db ? (
              <CodeLogIn
                // The form may be up before the problem is known: start it again with it
                key={google.problem ?? 'form'}
                lang={lang}
                title={t.dash.logInTitle}
                note={t.dash.logInNote}
                client={db}
                onSession={setSession}
                google
                startProblem={google.problem}
              />
            ) : (
              <p className="text-body">{t.dash.unavailable}</p>
            )}
            <p className="text-label text-ink-600">{t.dash.staysHere}</p>
            <p className="border-t border-line pt-5 text-body text-ink-600">
              {t.dash.newHere}{' '}
              <Link
                href={`${href(lang, '')}#get-app`}
                className="font-semibold text-brand-700 underline"
              >
                {t.dash.getAppFirst}
              </Link>
            </p>
          </div>
        </main>
      </div>
    </>
  );
}

function SignedIn({
  db,
  user,
  lang,
  words,
}: {
  db: SupabaseClient;
  user: Session['user'];
  lang: Lang;
  words: PageWords;
}) {
  const d = text[lang].dash;
  const t = useMemo(() => translator(words.page, lang), [words, lang]);
  const today = localToday();
  const ui = { lang, t, today };

  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await load(db, user.id);
      if (mine !== latest.current) return; // a newer one is on its way
      if (next.name) keepName(user.id, next.name);
      setData(next);
      setFailed(false);
    } catch {
      if (mine === latest.current) setFailed(true);
    }
  }, [db, user.id]);
  // Phones and family members change things too
  useEffect(() => follow(db, user.id, () => void refresh()), [db, user.id, refresh]);

  const [withFiles, setWithFiles] = useState(false);
  useEffect(() => void filesOn(db).then(setWithFiles), [db]);
  // How sending a bill went, with the item it was for
  const [sending, setSending] = useState<{ item: string; is: 'busy' | FileProblem } | null>(null);
  const send = async (to: { id: string; vault_id: string }, file: File) => {
    setSending({ item: to.id, is: 'busy' });
    const problem = await sendBill(db, to, file);
    setSending(problem && { item: to.id, is: problem });
    await refresh();
  };

  const items = useMemo(() => (data ? toItems(data, today) : []), [data, today]);
  const params = useSearchParams();
  const view = (params.get('view') ?? 'items') as View;
  const openId = params.get('item');
  const item = items.find((i) => i.id === openId) ?? null;
  const [query, setQuery] = useState('');
  // Why a save was refused, when the form it came from has gone (the item was deleted, or the vault is
  // now only to look at). Shown until they go somewhere else.
  const here = params.toString();
  const [refused, setRefused] = useState<{ why: SaveProblem; at: string } | null>(null);
  const notice = refused?.at === here ? refused.why : null;
  const vaults = data?.vaults.filter((v) => v.canEdit) ?? [];
  const family = data?.vaults.find((v) => v.kind === 'family');
  // Not the email while the name is on its way: only for somebody without a name
  const name = data
    ? data.name || user.email || (user.phone ? `+${user.phone}` : '')
    : keptName(user.id);

  // The panel is after the table in the page: take keyboards and screen readers to it
  const panelId = view === 'items' && item ? item.id : null;
  useEffect(() => {
    if (panelId) document.getElementById('item-title')?.focus({ preventScroll: true });
  }, [panelId]);

  const page = PAGES.includes(view);
  const listing = view === 'items' || (view !== 'new' && !page && !item);
  const title =
    view === 'new'
      ? t('itemForm.addTitle')
      : view === 'app'
        ? d.appTitle
        : page
          ? t(`${view}.title`)
          : view === 'edit' && item
            ? t('itemForm.editTitle')
            : view === 'claim' && item
              ? d.claimTitle
              : t('items.title');

  const nav = [
    { to: 'items' as const, label: t('items.title'), icon: Package, on: !page },
    {
      to: 'calendar' as const,
      label: t('calendar.title'),
      icon: CalendarDays,
      on: view === 'calendar',
    },
    { to: 'family' as const, label: t('family.title'), icon: Users, on: view === 'family' },
    {
      to: 'settings' as const,
      label: t('settings.title'),
      icon: Settings,
      on: view === 'settings',
    },
    { to: 'app' as const, label: text[lang].nav.getApp, icon: Smartphone, on: view === 'app' },
  ];

  return (
    <>
      <SkipLink lang={lang} />
      <div className="flex flex-1 flex-col lg:flex-row">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface p-4 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:flex-nowrap lg:flex-col lg:items-stretch lg:border-b-0 lg:border-r print:hidden">
          <Link href={href(lang, '')} className="flex min-h-12 items-center lg:px-2">
            <Logo lang={lang} />
          </Link>
          <nav
            aria-label={d.nav}
            className="order-last flex w-full gap-1 lg:order-none lg:flex-col"
          >
            {nav.map(({ to, label, icon: Icon, on }) => (
              <button
                key={to}
                type="button"
                onClick={() => go(to)}
                aria-current={on ? 'page' : undefined}
                className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-caption font-semibold leading-tight sm:min-h-12 sm:flex-none sm:flex-row sm:justify-start sm:gap-3 sm:rounded-pill sm:px-4 sm:text-label ${on ? 'bg-brand-50 text-brand-700' : 'text-ink-600 hover:bg-surface-2'}`}
              >
                <Icon size={18} aria-hidden />
                {label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 lg:ml-0 lg:mt-auto lg:flex-col lg:items-stretch lg:gap-3">
            <div className="flex items-center gap-2 lg:self-start">
              <DocsSearch lang={lang} keys />
              <ThemeSwitch lang={lang} />
              <LanguageSwitch lang={lang} label={text[lang].language} />
            </div>
            <div className="hidden min-w-0 border-t border-line px-2 pt-4 lg:block">
              <p className="truncate text-label font-semibold">{name ?? '\u00a0'}</p>
              {family ? <p className="truncate text-caption text-ink-600">{family.name}</p> : null}
            </div>
            <Link
              href={href(lang, 'feedback')}
              className="hidden min-h-11 items-center gap-2 rounded-pill px-2 text-label font-semibold text-ink-600 lg:flex"
            >
              <MessageSquare size={18} aria-hidden />
              {text[lang].footer.feedback}
            </Link>
            <button
              type="button"
              onClick={() => void logOut()}
              className="flex min-h-11 items-center gap-2 rounded-pill px-2 text-label font-semibold text-ink-600"
            >
              <LogOut size={18} aria-hidden />
              <span className="max-sm:sr-only">{d.logOut}</span>
            </button>
          </div>
        </header>

        <main id="main" className="flex min-w-0 flex-1 flex-col print:block">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3 print:hidden">
            {listing ? (
              <h1 className="sr-only">{title}</h1>
            ) : page ? (
              <h1 className="flex min-h-12 items-center text-[22px] font-semibold leading-tight sm:text-[26px]">
                {title}
              </h1>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => go('items', item?.id)}
                  aria-label={t('common.back')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-surface"
                >
                  <ArrowLeft size={20} aria-hidden />
                </button>
                <h1 className="min-w-0 flex-1 text-[22px] font-semibold leading-tight sm:text-[26px]">
                  {title}
                </h1>
              </>
            )}
            {listing && data ? (
              <>
                <label className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-pill border border-line bg-surface px-4 sm:max-w-[440px]">
                  <Search size={18} aria-hidden className="shrink-0 text-ink-600" />
                  <span className="sr-only">{d.search}</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={d.search}
                    className="min-h-12 w-full min-w-0 bg-transparent text-body outline-none"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => go('new')}
                  className="ml-auto flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-2 rounded-pill bg-primary text-label font-semibold text-on-primary sm:px-5"
                >
                  <Plus size={18} aria-hidden />
                  <span className="sr-only sm:not-sr-only">{t('items.add')}</span>
                </button>
              </>
            ) : null}
          </div>

          {failed ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 px-5 pt-5 text-body">
              {d.loadFailed}
              <button
                type="button"
                onClick={() => void refresh()}
                className="min-h-11 font-semibold text-brand-700 underline"
              >
                {d.retry}
              </button>
            </div>
          ) : null}

          {view === 'app' ? (
            <div className="m-auto flex max-w-[520px] flex-col items-center gap-5 p-8 text-center">
              <span className="rounded-md bg-brand-50 p-5 text-brand-700">
                <Smartphone size={32} aria-hidden />
              </span>
              <p className="text-body-l">{d.appBody}</p>
              <Stores lang={lang} />
              {withFiles && vaults.length ? (
                <button
                  type="button"
                  onClick={() => go('new')}
                  className="min-h-11 text-label font-semibold text-brand-700 underline underline-offset-4"
                >
                  {d.uploadInstead}
                </button>
              ) : null}
            </div>
          ) : !data ? (
            failed ? null : (
              <Loader label={d.loading} />
            )
          ) : view === 'calendar' ? (
            <CalendarView
              items={items}
              renewals={data.renewals}
              onOpen={(id) => go('items', id)}
              ui={ui}
            />
          ) : view === 'family' ? (
            <FamilyView
              db={db}
              data={data}
              items={items}
              userId={user.id}
              refresh={refresh}
              ui={ui}
            />
          ) : view === 'settings' ? (
            <SettingsView db={db} user={user} data={data} items={items} refresh={refresh} ui={ui} />
          ) : view === 'new' || (view === 'edit' && item?.canEdit) ? (
            <div className="p-5">
              <ItemForm
                key={view === 'new' ? 'new' : item!.id}
                item={view === 'new' ? null : item}
                items={items}
                vaults={vaults}
                defaults={data.defaults}
                onSave={async (changes) => {
                  const problem = await push(db, changes);
                  if (problem === 'deleted' || problem === 'forbidden')
                    setRefused({ why: problem, at: here });
                  // Even after a problem: part of it may have been saved, or the list was out of date
                  await refresh();
                  return problem;
                }}
                onDone={(id, bill, vault) => {
                  go('items', id);
                  if (bill) void send({ id, vault_id: vault }, bill);
                }}
                withFiles={withFiles}
                onCancel={() => go('items', item?.id)}
                onOpen={(id) => go('items', id)}
                ui={ui}
              />
            </div>
          ) : view === 'claim' && item ? (
            <div className="p-5 print:p-0">
              <ClaimKit
                key={item.id}
                item={item}
                customer={{
                  // A profile nobody has named is called after the email address
                  name: data?.name && data.name !== user.email?.split('@')[0] ? data.name : null,
                  phone: user.phone ? `+${user.phone}` : null,
                  email: user.email ?? null,
                }}
                words={words.claim}
                db={withFiles ? db : null}
                account={{ db, userId: user.id }}
                onPlans={() => go('settings')}
                ui={ui}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col lg:flex-row">
              <div
                className={`min-w-0 flex-1 flex-col gap-5 p-5 ${item ? 'hidden lg:flex' : 'flex'}`}
              >
                {notice ? (
                  <p
                    role="alert"
                    className="rounded-md bg-expiring-50 p-4 text-body text-expiring-700"
                  >
                    {d.saveErrors[notice]}
                  </p>
                ) : openId && !item && !failed ? (
                  <p role="status" className="rounded-md bg-surface p-4 text-body">
                    {t('itemDetail.notFound')}
                  </p>
                ) : null}
                <ItemsView
                  items={items}
                  query={query}
                  openId={item?.id ?? null}
                  onOpen={(id) => go('items', id)}
                  hasFamily={!!family}
                  ui={ui}
                />
              </div>
              {item ? (
                <div className="border-line bg-surface lg:w-[400px] lg:shrink-0 lg:border-l">
                  <ItemPanel
                    key={item.id}
                    item={item}
                    ui={ui}
                    db={withFiles ? db : null}
                    sending={sending?.item === item.id ? sending.is : null}
                    onSend={(file) => void send(item, file)}
                    onClose={() => go('items')}
                    onEdit={() => go('edit', item.id)}
                    onClaim={() => go('claim', item.id)}
                  />
                </div>
              ) : null}
            </div>
          )}
        </main>
      </div>
    </>
  );
}
