'use client';
// Who is logged in, on the public pages: "Log in" until somebody is, then their name with a small menu.
// The session is the dashboard's, kept by this tab only (dash/data.ts). Its code is fetched only when there
// is one, so that visitors don't download it.
import { initials } from '@sambhal/shared';
import { ChevronDown, LayoutDashboard, LogOut, User } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { keepName, keptName, SESSION_KEY } from '@/dash/keys';
import { href, type Lang } from '@/site';
import { text } from '@/text';

interface Who {
  /** Null until it is known; the email or number of somebody without one */
  name: string | null;
  email: string | null;
}

/** Null: nobody, or not known yet */
function useWho() {
  const [who, setWho] = useState<Who | null>(null);
  useEffect(() => {
    if (!window.sessionStorage.getItem(SESSION_KEY)) return;
    let over = false;
    let stop = () => undefined as void;
    void import('@/dash/data')
      .then(({ client }) => {
        const db = client();
        if (!db || over) return;
        const { data } = db.auth.onAuthStateChange((_event, session) => {
          if (!session) return setWho(null);
          const { id, email, phone } = session.user;
          const known = email || (phone ? `+${phone}` : '');
          setWho((w) => w ?? { name: keptName(id), email: known || null });
          // Not awaited here: the library is still busy with the session while it tells us
          setTimeout(() => {
            void db
              .from('profiles')
              .select('display_name')
              .eq('id', id)
              .maybeSingle()
              .then(({ data: profile }) => {
                const name = (profile?.display_name as string | null)?.trim();
                if (name) keepName(id, name);
                if (!over) setWho((w) => w && { ...w, name: name || w.name || known });
              });
          }, 0);
        });
        stop = () => data.subscription.unsubscribe();
      })
      .catch(() => undefined); // offline: "Log in" stays, and leads to the dashboard
    return () => {
      over = true;
      stop();
    };
  }, []);
  return who;
}

/** The same words in the footer */
export function AccountLink({ lang, className }: { lang: Lang; className: string }) {
  const t = text[lang].nav;
  return (
    <Link href={href(lang, 'app')} className={className}>
      {useWho() ? t.dashboard : t.logIn}
    </Link>
  );
}

export function Account({ lang }: { lang: Lang }) {
  const t = text[lang];
  const who = useWho();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  if (!who) {
    return (
      <Link
        href={href(lang, 'app')}
        className="flex min-h-11 items-center px-2 text-label font-semibold"
      >
        {t.nav.logIn}
      </Link>
    );
  }
  // The name is on its way: its place, and nothing else in it
  if (who.name === null) {
    return (
      <span aria-hidden className="flex min-h-11 items-center gap-2 px-1">
        <span className="h-9 w-9 shrink-0 rounded-pill bg-surface-2" />
        <span className="hidden h-3 w-14 rounded-pill bg-surface-2 sm:block" />
      </span>
    );
  }
  const row =
    'flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-label font-semibold hover:bg-surface-2';
  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={`${t.nav.account}: ${who.name}`}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 items-center gap-2 rounded-pill px-1 text-label font-semibold"
      >
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-brand-50 text-brand-700"
        >
          {initials(who.name) || <User size={18} />}
        </span>
        <span className="hidden max-w-[120px] truncate sm:block">{who.name.split(/\s+/)[0]}</span>
        <ChevronDown size={16} aria-hidden className="hidden sm:block" />
      </button>
      {open ? (
        <div
          id="account-menu"
          className="absolute right-0 top-full z-20 mt-2 w-[min(260px,calc(100vw-40px))] rounded-md border border-line bg-surface p-2 shadow-1"
        >
          <div className="border-b border-line px-3 pb-3 pt-2">
            <p className="truncate text-label font-semibold">{who.name}</p>
            {who.email && who.email !== who.name ? (
              <p className="truncate text-caption text-ink-600">{who.email}</p>
            ) : null}
          </div>
          <Link href={href(lang, 'app')} className={`${row} mt-2`}>
            <LayoutDashboard size={18} aria-hidden />
            {t.nav.dashboard}
          </Link>
          <button
            type="button"
            className={row}
            onClick={() => {
              setOpen(false);
              void import('@/dash/data').then(({ logOut }) => logOut());
            }}
          >
            <LogOut size={18} aria-hidden />
            {t.dash.logOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}
