'use client';
// A family invite opened without the app (/j/CODE; public/_redirects): open the app, or type the code
import { Users } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import type { Lang } from '@/site';
import { text } from '@/text';
import { Stores } from './Stores';
import { Notice } from './ui';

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
    <Notice icon={<Users size={26} aria-hidden />} title={t.title}>
      {code === '' ? (
        <p className="text-body-l font-normal text-ink-600">{t.noCode}</p>
      ) : (
        <>
          <p className="text-body-l font-normal text-ink-600">{t.body}</p>
          <a
            href={code ? `sambhal://j/${code}` : undefined}
            className="flex min-h-14 w-full items-center justify-center rounded-pill bg-primary px-6 text-body-l font-semibold text-on-primary"
          >
            {t.open}
          </a>
          <div className="w-full rounded-md bg-surface-2 p-5">
            <p className="text-body text-ink-600">{t.code}</p>
            <p className="pt-1 font-display text-[34px] font-semibold leading-tight tracking-wide">
              {code ?? '…'}
            </p>
          </div>
        </>
      )}
      <div className="flex w-full flex-col items-center gap-4 border-t border-line pt-6">
        <p className="text-body">{t.noApp}</p>
        <Stores lang={lang} />
      </div>
    </Notice>
  );
}
