'use client';
import { SearchX } from 'lucide-react';
import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import type { Lang } from '@/site';
import { text } from '@/text';
import { primary } from './form';
import { Notice } from './ui';

const never = () => () => {};

/** The page is made once for every unknown address; only the browser knows which it was */
export function NotFound({ frames }: { frames: Record<Lang, ReactNode> }) {
  const hindi = useSyncExternalStore(
    never,
    () => /^\/hi(\/|$)/.test(window.location.pathname),
    () => false,
  );
  useEffect(() => {
    if (!hindi) return;
    document.documentElement.lang = 'hi';
    document.title = `${text.hi.notFound.title} · ${text.hi.name}`;
  }, [hindi]);
  return frames[hindi ? 'hi' : 'en'];
}

export function NotFoundNotice({ lang }: { lang: Lang }) {
  const t = text[lang].notFound;
  return (
    <Notice lang={lang} icon={<SearchX size={26} aria-hidden />} title={t.title}>
      <p className="text-body-l font-normal text-ink-600">{t.body}</p>
      <a href={lang === 'hi' ? '/hi' : '/'} className={`${primary} flex items-center`}>
        {t.home}
      </a>
    </Notice>
  );
}
