// Privacy, terms and support (Designs/Web - Privacy policy): side menu, "In short", numbered sections,
// and who to write to
import { ChevronDown, CircleCheck, Mail } from 'lucide-react';
import Link from 'next/link';
import { type Doc, legal, type LegalPage } from '@/legal';
import { href, type Lang, site } from '@/site';
import { fill, text } from '@/text';
import { PrintButton } from './PrintButton';
import { IconTile, panel } from './ui';

export function Document({ lang, page }: { lang: Lang; page: LegalPage }) {
  const t = text[lang];
  const doc: Doc = legal[lang][page];
  const menu = [
    ['privacy', t.footer.privacy],
    ['terms', t.footer.terms],
    ['refunds', t.footer.refunds],
    ['fair-design', t.footer.fair],
    ['about', t.footer.aboutUs],
    ['contact', t.footer.contact],
    ['docs', t.docs.title],
    ['support', t.footer.support],
    ['feedback', t.footer.feedback],
    ['delete-account', t.footer.delete],
  ] as const;
  const date = doc.updated
    ? new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
        dateStyle: 'long',
        timeZone: 'UTC',
        numberingSystem: 'latn',
      }).format(new Date(doc.updated))
    : '';
  return (
    <div className="flex flex-col gap-8 md:gap-12">
      <header>
        <h1 className="page-title font-semibold">{doc.title}</h1>
        {doc.version ? (
          <p className="pt-3 text-body text-ink-600">{fill(t.version, { v: doc.version, date })}</p>
        ) : null}
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-12 print:block">
        <nav
          aria-label={doc.title}
          className="flex flex-wrap gap-2 print:hidden md:sticky md:top-24 md:flex-col md:flex-nowrap md:gap-1"
        >
          {menu.map(([to, label]) => (
            <Link
              key={to}
              href={href(lang, to)}
              aria-current={to === page ? 'page' : undefined}
              className={`flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-label ${
                to === page
                  ? 'border-transparent bg-brand-50 font-semibold text-brand-700'
                  : 'border-line bg-surface font-normal text-ink-600 hover:text-ink-900 md:border-transparent md:bg-transparent'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <article className="flex min-w-0 flex-col gap-5">
          {doc.short ? (
            <section aria-labelledby="short" className="rounded-lg bg-brand-50 p-6 md:p-8">
              <h2 id="short" className="pb-3 text-headline font-semibold">
                {t.inShort}
              </h2>
              <ul className="flex flex-col gap-2">
                {doc.short.map((s) => (
                  <li key={s} className="flex gap-3 text-body">
                    <CircleCheck
                      size={20}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-covered-600"
                    />
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {page === 'support' ? (
            <div className="flex flex-col gap-3">
              {doc.sections.map((s, i) => (
                <details key={s.title} open={i === 0} className={`${panel} group`}>
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
                    <h2 className="font-sans text-body-l font-semibold">{s.title}</h2>
                    <ChevronDown
                      size={20}
                      aria-hidden
                      className="shrink-0 text-ink-600 group-open:rotate-180 motion-safe:transition-transform"
                    />
                  </summary>
                  <div className="flex flex-col gap-3 px-5 pb-6">
                    <Words section={s} />
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className={`${panel} divide-y divide-line px-6 md:px-8`}>
              {doc.sections.map((s, i) => (
                <section key={s.title} className="flex flex-col gap-3 py-7">
                  <h2 className="text-[24px] font-semibold leading-tight">{`${i + 1}. ${s.title}`}</h2>
                  <Words section={s} />
                </section>
              ))}
            </div>
          )}
          <section className={`${panel} flex flex-wrap items-center gap-4 p-6 text-body`}>
            <IconTile>
              <Mail size={22} aria-hidden />
            </IconTile>
            <p className="min-w-0 flex-1 basis-60">
              {page === 'support' ? null : (
                <>
                  <span className="block font-semibold">{t.contact}</span>
                  <span className="block">{site.seller.officer}</span>
                  <a
                    href={`tel:${site.seller.phone.replace(/[^+\d]/g, '')}`}
                    className="block text-brand-700 underline underline-offset-4"
                  >
                    {site.seller.phone}
                  </a>
                </>
              )}
              <a
                href={`mailto:${site.contact}`}
                className="font-semibold text-brand-700 underline underline-offset-4"
              >
                {site.contact}
              </a>
              <span className="block text-ink-600">{t.reply}</span>
            </p>
            {['support', 'about', 'contact'].includes(page) ? null : (
              <PrintButton label={t.savePdf} />
            )}
          </section>
        </article>
      </div>
    </div>
  );
}

function Words({ section }: { section: Doc['sections'][number] }) {
  return (
    <>
      {section.text?.map((p) => (
        <p key={p} className="max-w-[640px] text-body text-ink-600">
          {p}
        </p>
      ))}
      {section.list ? (
        <ul className="flex max-w-[640px] list-disc flex-col gap-2 pl-5 text-body text-ink-600 marker:text-brand-600">
          {section.list.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
