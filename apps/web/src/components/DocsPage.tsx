// What the app does and how, in groups, with a link to each topic (src/docs)
import Link from 'next/link';
import type { Group } from '@/docs/types';
import { href, type Lang } from '@/site';
import { text } from '@/text';
import { DocsSearch } from './DocsSearch';
import { TopicBody } from './TopicBody';
import { panel } from './ui';

export function DocsPage({ lang, groups }: { lang: Lang; groups: readonly Group[] }) {
  const t = text[lang];
  const link = 'font-semibold text-brand-700 underline underline-offset-4';
  return (
    <div className="flex flex-col gap-8 md:gap-12">
      <header className="flex flex-col gap-5">
        <div>
          <h1 className="page-title font-semibold">{t.docs.title}</h1>
          <p className="pt-3 text-body-l text-ink-600">{t.docs.intro}</p>
        </div>
        <DocsSearch lang={lang} wide />
      </header>
      <div className="grid items-start gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-12 print:block">
        <nav
          aria-label={t.docs.parts}
          className="flex flex-wrap gap-2 print:hidden md:sticky md:top-24 md:flex-col md:flex-nowrap md:gap-1"
        >
          {groups.map((g) => (
            <a
              key={g.id}
              href={`#${g.id}`}
              className="flex min-h-11 items-center rounded-pill border border-line bg-surface px-4 text-label font-normal text-ink-600 hover:text-ink-900 md:border-transparent md:bg-transparent"
            >
              {g.title}
            </a>
          ))}
        </nav>
        <div className="flex min-w-0 flex-col gap-10">
          {groups.map((g) => (
            <section
              key={g.id}
              id={g.id}
              aria-labelledby={`${g.id}-title`}
              className="scroll-mt-24"
            >
              <h2 id={`${g.id}-title`} className="pb-4 text-[26px] font-semibold leading-tight">
                {g.title}
              </h2>
              <div className={`${panel} divide-y divide-line px-5 md:px-8`}>
                {g.topics.map((topic) => (
                  <article
                    key={topic.id}
                    id={topic.id}
                    aria-labelledby={`${topic.id}-title`}
                    className="flex scroll-mt-20 flex-col gap-3 py-7"
                  >
                    <h3 id={`${topic.id}-title`} className="text-headline font-semibold">
                      {topic.title}
                    </h3>
                    <TopicBody topic={topic} lang={lang} />
                  </article>
                ))}
              </div>
            </section>
          ))}
          <section className={`${panel} flex flex-col gap-2 p-6 text-body`}>
            <h2 className="text-headline font-semibold">{t.docs.more}</h2>
            <p className="text-ink-600">{t.docs.moreBody}</p>
            <p className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
              <Link href={href(lang, 'support')} className={link}>
                {t.footer.support}
              </Link>
              <Link href={href(lang, 'feedback')} className={link}>
                {t.footer.feedback}
              </Link>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
