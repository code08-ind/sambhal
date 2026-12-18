'use client';
import { usePathname } from 'next/navigation';
import type { Lang } from '@/site';

/** The same page in the other language. Plain links: the two languages have their own <html lang>. */
export function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  const path = usePathname().replace(/^\/hi(?=\/|$)/, '') || '/';
  const options = [
    { code: 'en', short: 'EN', name: 'English', to: path },
    { code: 'hi', short: 'हिं', name: 'हिंदी', to: path === '/' ? '/hi' : `/hi${path}` },
  ] as const;
  return (
    <nav aria-label={label} className="flex rounded-pill bg-surface p-1">
      {options.map((o) => (
        <a
          key={o.code}
          href={o.to}
          hrefLang={o.code}
          lang={o.code}
          aria-label={o.name}
          aria-current={o.code === lang ? 'true' : undefined}
          className={`flex min-h-9 min-w-11 items-center justify-center rounded-pill px-3 text-label font-semibold ${o.code === lang ? 'bg-primary text-on-primary' : 'text-ink-600'}`}
        >
          {o.short}
        </a>
      ))}
    </nav>
  );
}
