// Privacy, terms and support (Designs/Web - Privacy policy): side menu, "In short", numbered sections,
// and who to write to
import { CircleCheck, Mail } from 'lucide-react';
import Link from 'next/link';
import { type Doc, legal } from '@/legal';
import { href, type Lang, site } from '@/site';
import { fill, text } from '@/text';

export function Document({ lang, page }: { lang: Lang; page: 'privacy' | 'terms' | 'support' }) {
  const t = text[lang];
  const doc: Doc = legal[lang][page];
  const menu = [
    ['privacy', t.footer.privacy],
    ['terms', t.footer.terms],
    ['support', t.footer.support],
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
    <div className="grid gap-8 md:grid-cols-[220px_1fr]">
      <nav aria-label={t.footer.label} className="hidden flex-col gap-1 md:flex">
        {menu.map(([to, label]) => (
          <Link
            key={to}
            href={href(lang, to)}
            aria-current={to === page ? 'page' : undefined}
            className={`flex min-h-11 items-center rounded-pill px-4 text-body ${to === page ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-600 hover:text-ink-900'}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <article className="flex min-w-0 flex-col gap-5">
        <header>
          <h1 className="text-display font-semibold">{doc.title}</h1>
          {doc.version ? (
            <p className="pt-1 text-body text-ink-600">
              {fill(t.version, { v: doc.version, date })}
            </p>
          ) : null}
        </header>
        {doc.short ? (
          <section aria-labelledby="short" className="rounded-lg bg-brand-50 p-6">
            <h2 id="short" className="pb-3 text-headline font-semibold">
              {t.inShort}
            </h2>
            <ul className="flex flex-col gap-2">
              {doc.short.map((s) => (
                <li key={s} className="flex gap-3 text-body">
                  <CircleCheck size={20} aria-hidden className="mt-0.5 shrink-0 text-covered-600" />
                  {s}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <div className="divide-y divide-line rounded-lg bg-surface px-6">
          {doc.sections.map((s, i) => (
            <section key={s.title} className="flex flex-col gap-3 py-6">
              <h2 className="text-headline font-semibold">
                {doc.version ? `${i + 1}. ${s.title}` : s.title}
              </h2>
              {s.text?.map((p) => (
                <p key={p} className="text-body text-ink-600">
                  {p}
                </p>
              ))}
              {s.list ? (
                <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-ink-600">
                  {s.list.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
        <section className="flex flex-wrap items-center gap-4 rounded-lg bg-surface p-6 text-body">
          <Mail size={22} aria-hidden />
          <p>
            {page === 'support' ? '' : `${t.contact} · `}
            <a href={`mailto:${site.contact}`} className="font-semibold text-brand-700 underline">
              {site.contact}
            </a>
            {` · ${t.reply}`}
          </p>
        </section>
      </article>
    </div>
  );
}
