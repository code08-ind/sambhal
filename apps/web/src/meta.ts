import type { Metadata } from 'next';
import { legal, type LegalPage } from './legal';
import { href, type Lang, type PageName, site } from './site';
import { text } from './text';

/** Title, description, and where the same page is in the other language */
export function pageMeta(lang: Lang, page: PageName): Metadata {
  const t = text[lang];
  const doc = page in legal[lang] ? legal[lang][page as LegalPage] : null;
  const title =
    page === ''
      ? t.homeTitle
      : `${doc?.title ?? (page === 'docs' ? t.docs.title : page === 'join' ? t.join.title : page === 's' ? t.shared.title : page === 'stop-emails' ? t.stopEmails.title : page === 'app' ? t.dash.title : page === 'feedback' ? t.feedback.title : t.remove.title)} · ${t.name}`;
  const description =
    doc?.description ??
    (page === 'docs'
      ? t.docs.intro
      : page === 'join'
        ? t.join.body
        : page === 's'
          ? t.shared.about
          : page === 'stop-emails'
            ? t.stopEmails.body
            : page === 'app'
              ? t.dash.welcomeBody
              : page === 'delete-account'
                ? t.remove.intro
                : page === 'feedback'
                  ? t.feedback.intro
                  : t.homeDescription);
  return {
    metadataBase: new URL(site.url),
    title,
    description,
    alternates: {
      canonical: href(lang, page),
      languages: { en: href('en', page), hi: href('hi', page) },
    },
    openGraph: { title, description, siteName: t.name, locale: lang === 'hi' ? 'hi_IN' : 'en_IN' },
    // An invite or a shared thing is for who was sent it, and the dashboard is behind a log-in: not
    // for search engines
    ...(page === 'join' || page === 'app' || page === 's' || page === 'stop-emails'
      ? { robots: { index: false } }
      : {}),
  };
}
