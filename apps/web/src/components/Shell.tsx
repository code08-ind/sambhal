// The page itself (Html), and the frame around the public pages (SiteFrame): skip link, header with
// the language switch, footer. The dashboard brings its own frame.
import Link from 'next/link';
import { Anek_Devanagari, Anek_Latin, DM_Sans, Noto_Sans_Devanagari } from 'next/font/google';
import type { ReactNode } from 'react';
import { href, type Lang } from '@/site';
import { text } from '@/text';
import { Account, AccountLink } from './Account';
import { DocsSearch } from './DocsSearch';
import { BillMark } from './home/art';
import { LanguageSwitch } from './LanguageSwitch';
import { Monitoring } from './Monitoring';
import { ThemeSwitch } from './ThemeSwitch';
import { THEME_START } from './themeStart';

const body = DM_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-body' });
const anek = Anek_Latin({ subsets: ['latin'], variable: '--font-anek' });
const anekHindi = Anek_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-anek-hindi',
  preload: false,
});
const noto = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-noto',
  preload: false,
});

export function Logo({ lang }: { lang: Lang }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-gradient-to-br from-brand-start to-brand-end text-white ring-1 ring-white/25">
        <BillMark size={24} />
      </span>
      <span className="font-display text-[24px] font-semibold leading-none">{text[lang].name}</span>
    </span>
  );
}

export function Html({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html
      lang={lang}
      // The script below adds data-theme before React starts
      suppressHydrationWarning
      className={`${body.variable} ${noto.variable} ${anek.variable} ${anekHindi.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_START }} />
      </head>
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

const FOOTER_LINK =
  'flex min-h-11 items-center text-body text-ink-600 hover:text-ink-900 md:min-h-9';

export function SiteFrame({ lang, children }: { lang: Lang; children: ReactNode }) {
  const t = text[lang];
  const home = href(lang, '');
  const columns = [
    [
      t.footer.product,
      [`${home}#features`, t.nav.features],
      [`${home}#pricing`, t.nav.pricing],
      [href(lang, 'about'), t.footer.aboutUs],
      [href(lang, 'app'), t.nav.logIn],
    ],
    [
      t.footer.help,
      [href(lang, 'docs'), t.docs.title],
      [href(lang, 'support'), t.footer.support],
      [href(lang, 'contact'), t.footer.contact],
      [href(lang, 'feedback'), t.footer.feedback],
      [href(lang, 'delete-account'), t.footer.delete],
    ],
    [
      t.footer.legal,
      [href(lang, 'privacy'), t.footer.privacy],
      [href(lang, 'terms'), t.footer.terms],
      [href(lang, 'refunds'), t.footer.refunds],
      [href(lang, 'fair-design'), t.footer.fair],
    ],
  ] as [string, ...[string, string][]][];
  return (
    <>
      <SkipLink lang={lang} />
      <header className="top-0 z-10 print:hidden border-b border-line bg-canvas/90 backdrop-blur-md min-[380px]:sticky">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-2 gap-y-2 px-5 py-2.5 sm:gap-x-6">
          <Link href={href(lang, '')} className="not-from-app flex min-h-12 items-center">
            <Logo lang={lang} />
          </Link>
          <span className="only-from-app flex min-h-12 items-center">
            <Logo lang={lang} />
          </span>
          <nav aria-label={t.nav.label} className="not-from-app hidden gap-2 md:flex">
            {(
              [
                [`${href(lang, '')}#features`, t.nav.features],
                [`${href(lang, '')}#pricing`, t.nav.pricing],
                [href(lang, 'docs'), t.docs.title],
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
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <DocsSearch lang={lang} keys />
            <ThemeSwitch lang={lang} />
            <LanguageSwitch lang={lang} label={t.language} />
            <div className="not-from-app">
              <Account lang={lang} />
            </div>
            <Link
              href={`${href(lang, '')}#get-app`}
              className="not-from-app hidden min-h-11 items-center rounded-pill bg-primary px-5 text-label font-semibold text-on-primary sm:flex"
            >
              {t.nav.getApp}
            </Link>
          </div>
        </div>
      </header>
      <div className="glow print:[background:none] flex flex-1 flex-col">
        <main id="main" className="mx-auto w-full max-w-[1080px] flex-1 px-5 py-10 md:py-16">
          {children}
        </main>
      </div>
      <footer className="print:hidden border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-10 px-5 pb-6 pt-12">
          <div className="grid gap-10 md:grid-cols-[1.4fr_2fr]">
            <div className="flex flex-col items-start gap-4">
              <Logo lang={lang} />
              <p className="max-w-[300px] text-body text-ink-600">{t.footer.about}</p>
            </div>
            <nav
              aria-label={t.footer.label}
              className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3"
            >
              {columns.map(([title, ...links], i) => (
                <div key={title} className={i ? undefined : 'not-from-app'}>
                  <p className="pb-2 text-label font-semibold">{title}</p>
                  <ul>
                    {links.map(([to, label]) => (
                      <li key={to}>
                        {to === href(lang, 'app') ? (
                          <AccountLink lang={lang} className={FOOTER_LINK} />
                        ) : (
                          <Link href={to} className={FOOTER_LINK}>
                            {label}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          <p className="border-t border-line pt-6 text-label font-normal text-ink-600">
            {t.footer.made}
          </p>
        </div>
      </footer>
    </>
  );
}
