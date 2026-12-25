// What the app does and how, in groups, with a link to each topic (src/docs)
import Link from 'next/link';
import type { Group } from '@/docs/types';
import { href, type Lang } from '@/site';
import { text } from '@/text';
import { DocsNav } from './DocsNav';
import { DocsSearch } from './DocsSearch';
import { TopicBody } from './TopicBody';

export function DocsPage({ lang, groups }: { lang: Lang; groups: readonly Group[] }) {
  const t = text[lang];
  const link = 'font-semibold text-brand-700 underline underline-offset-4';
  // Below the header, and on a phone below the menu too
  const stop = 'scroll-mt-[148px] lg:scroll-mt-24';
  return (
    <div
      data-glide
      className="md:grid md:grid-cols-[240px_minmax(0,1fr)] md:items-start md:gap-8 lg:gap-12 print:block"
    >
      <DocsNav parts={groups} title={t.docs.title} label={t.docs.parts} />
      <div className="min-w-0 max-w-[680px]">
        <header className="flex flex-col gap-5">
          <div>
            <h1 className="page-title font-semibold">{t.docs.title}</h1>
            <p className="pt-3 text-body-l text-ink-600">{t.docs.intro}</p>
          </div>
          <DocsSearch lang={lang} wide />
        </header>
        {groups.map((g) => (
          <section
            key={g.id}
            id={g.id}
            aria-labelledby={`${g.id}-title`}
            className={`${stop} mt-10 border-t border-line pt-10`}
          >
            <h2 id={`${g.id}-title`} className="text-[30px] font-semibold leading-tight">
              {g.title}
            </h2>
            {g.topics.map((topic) => (
              <article
                key={topic.id}
                id={topic.id}
                aria-labelledby={`${topic.id}-title`}
                className={`${stop} flex flex-col gap-3 pt-9`}
              >
                <h3 id={`${topic.id}-title`} className="text-headline font-semibold">
                  {topic.title}
                </h3>
                <TopicBody topic={topic} lang={lang} />
              </article>
            ))}
          </section>
        ))}
        <section className="mt-12 flex flex-col gap-2 border-t border-line pt-10 text-body print:hidden">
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
  );
}
