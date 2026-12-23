// The page itself (Html), and the frame around the public pages (SiteFrame): skip link, header with
// the language switch, footer. The dashboard brings its own frame.
import Link from 'next/link';
import { Inter, Noto_Sans_Devanagari } from 'next/font/google';
import type { ReactNode } from 'react';
import { href, type Lang } from '@/site';
import { text } from '@/text';
import { BillMark } from './home/art';
import { LanguageSwitch } from './LanguageSwitch';
import { Monitoring } from './Monitoring';

const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter' });
const noto = Noto_Sans_Devanagari({ subsets: ['devanagari'], variable: '--font-noto' });

export function Logo({ lang }: { lang: Lang }) {
  return (
    <span className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-gradient-to-br from-brand-start to-brand-end text-white">
        <BillMark size={24} />
      </span>
      <span className="text-headline font-semibold">{text[lang].name}</span>
    </span>
  );
}

export function Html({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html lang={lang} className={`${inter.variable} ${noto.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas text-ink-900 antialiased">
        {children}
        <Monitoring />
      </body>
    </html>
  );
}

export function SkipLink({ lang }: { lang: Lang }) {
  return (
    <a
      href="#main"
      className="sr-only z-10 rounded-pill bg-primary px-5 py-3 text-on-primary focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
    >
      {text[lang].skip}
    </a>
  );
}

export function SiteFrame({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = text[lang];
  const links = [
    ['privacy', t.footer.privacy],
    ['terms', t.footer.terms],
    ['support', t.footer.support],
    ['delete-account', t.footer.delete],
  ] as const;
  return (
    <>
      <SkipLink lang={lang} />
      <header className="top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur-md min-[380px]:sticky">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
          <Link href={href(lang, '')} className="flex min-h-12 items-center">
            <Logo lang={lang} />
          </Link>
          <nav aria-label={t.nav.label} className="hidden gap-2 md:flex">
            {(
              [
                [`${href(lang, '')}#features`, t.nav.features],
                [`${href(lang, '')}#pricing`, t.nav.pricing],
                [href(lang, 'support'), t.nav.help],
              ] as const
            ).map(([to, label]) => (
              <Link
                key={to}
                href={to}
                className="flex min-h-12 items-center px-3 text-body text-ink-600 hover:text-ink-900"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <LanguageSwitch lang={lang} label={t.language} />
            <Link
              href={href(lang, 'app')}
              className="flex min-h-11 items-center px-2 text-label font-semibold"
            >
              {t.nav.logIn}
            </Link>
            <Link
              href={`${href(lang, '')}#get-app`}
              className="hidden min-h-11 items-center rounded-pill bg-primary px-5 text-label font-semibold text-on-primary sm:flex"
            >
              {t.nav.getApp}
            </Link>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-[1080px] flex-1 px-5 py-8 md:py-12">
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 text-body text-ink-600">
          <p>{t.footer.made}</p>
          <nav aria-label={t.footer.label} className="flex flex-wrap gap-x-5">
            {links.map(([page, label]) => (
              <Link
                key={page}
                href={href(lang, page)}
                className="flex min-h-11 items-center hover:text-ink-900"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </>
  );
}
