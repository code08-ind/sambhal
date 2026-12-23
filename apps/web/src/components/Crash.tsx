'use client';
import { useEffect } from 'react';
import { report } from '@/monitoring';
import { href, type Lang } from '@/site';
import { text } from '@/text';

/** Shown in place of a page that crashed */
export function Crash({ lang, error, reset }: { lang: Lang; error: Error; reset: () => void }) {
  const t = text[lang].crash;
  useEffect(() => report(error), [error]);
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-4 px-5 py-12">
      <h1 className="page-title font-semibold">{t.title}</h1>
      <p role="alert" className="text-body-l font-normal text-ink-600">
        {t.body}
      </p>
      <button
        type="button"
        onClick={reset}
        className="min-h-12 self-start rounded-pill bg-primary px-6 text-label font-semibold text-on-primary"
      >
        {t.again}
      </button>
      {/* A full load, not a link: what crashed may still be in memory */}
      <a
        href={href(lang, '')}
        className="flex min-h-11 items-center self-start font-semibold text-brand-700 underline"
      >
        {text[lang].notFound.home}
      </a>
    </main>
  );
}
