'use client';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import type { Lang } from '@/site';

/**
 * The same page in the other language. Plain links: the two languages have their own <html lang>.
 * On a phone only the other language shows, to leave room in the header.
 */
export function LanguageSwitch({ lang, label }: { lang: Lang; label: string }) {
  // The address bar, not the route: an invite link is /j/CODE there, but the page was built as /join.
  // Null while the page starts up. React keeps the built links even where they differ, so `key` below
  // makes new ones as soon as the address is known.
  const route = usePathname();
  const address = useSyncExternalStore(
    () => () => undefined,
    // ?view= says what is open in the dashboard; the code in a "stop these emails" link is after the #
    () => window.location.pathname + window.location.search + window.location.hash,
    () => null,
  );
  const path = (address ?? route).replace(/^\/hi(?=[/?#]|$)/, '') || '/';
  const options = [
    { code: 'en', short: 'EN', name: 'English', to: path },
    { code: 'hi', short: 'हिं', name: 'हिंदी', to: path === '/' ? '/hi' : `/hi${path}` },
  ] as const;
  return (
    <nav aria-label={label} className="flex rounded-pill border border-line bg-surface p-0.5">
      {options.map((o) => (
        <a
          key={`${o.code}-${address === null ? 'built' : 'live'}`}
          href={o.to}
          hrefLang={o.code}
          lang={o.code}
          aria-label={o.name}
          aria-current={o.code === lang ? 'true' : undefined}
          className={`flex min-h-11 min-w-11 items-center justify-center rounded-pill px-2 text-label font-semibold ${o.code === lang ? 'bg-primary text-on-primary max-[439px]:hidden' : 'text-ink-600'}`}
        >
          {o.short}
        </a>
      ))}
    </nav>
  );
}
