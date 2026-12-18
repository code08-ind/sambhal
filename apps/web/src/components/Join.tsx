'use client';
// A family invite opened without the app (/j/CODE; public/_redirects): open the app, or type the code
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import type { Lang } from '@/site';
import { text } from '@/text';
import { Stores } from './Stores';

/** The code in the address the visitor opened. The address bar keeps /j/CODE; Next sees /join. */
function codeInAddress(): string {
  const last = window.location.pathname.split('/').pop() ?? '';
  const code = last.replace(/[^a-z0-9]/gi, '').toUpperCase();
  return code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : '';
}

export function Join({ lang }: { lang: Lang }) {
  const t = text[lang].join;
  usePathname(); // re-read the address after moving between pages
  const code = useSyncExternalStore(
    () => () => undefined,
    codeInAddress,
    () => null, // not known while the page is built
  );
  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-6 rounded-lg bg-surface p-8">
      <h1 className="text-display font-semibold">{t.title}</h1>
      {code === '' ? (
        <p className="text-body-l">{t.noCode}</p>
      ) : (
        <>
          <p className="text-body-l text-ink-600">{t.body}</p>
          <a
            href={code ? `sambhal://j/${code}` : undefined}
            className="flex min-h-14 items-center justify-center rounded-pill bg-primary px-6 text-body-l font-semibold text-on-primary"
          >
            {t.open}
          </a>
          <div className="rounded-md bg-surface-2 p-5">
            <p className="text-body text-ink-600">{t.code}</p>
            <p className="pt-1 text-title font-semibold tabular-nums">{code ?? '…'}</p>
          </div>
        </>
      )}
      <div className="flex flex-col gap-3 border-t border-line pt-6">
        <p className="text-body">{t.noApp}</p>
        <Stores lang={lang} />
      </div>
    </div>
  );
}
