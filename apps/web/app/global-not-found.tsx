import type { Metadata } from 'next';
import { NotFound, NotFoundNotice } from '@/components/NotFound';
import { Html, SiteFrame } from '@/components/Shell';
import { text } from '@/text';
import './globals.css';

export const metadata: Metadata = { title: `${text.en.notFound.title} · ${text.en.name}` };

const frame = (lang: 'en' | 'hi') => (
  <div lang={lang} className="contents">
    <SiteFrame lang={lang}>
      <NotFoundNotice lang={lang} />
    </SiteFrame>
  </div>
);

/** In Hindi under /hi, else in English */
export default function Page() {
  return (
    <Html lang="en">
      <NotFound frames={{ en: frame('en'), hi: frame('hi') }} />
    </Html>
  );
}
