import type { Metadata } from 'next';
import { Html, SiteFrame } from '@/components/Shell';
import { text } from '@/text';
import './globals.css';

export const metadata: Metadata = { title: `${text.en.notFound.title} · ${text.en.name}` };

/** One page for both languages: an unknown address has no language */
export default function NotFound() {
  return (
    <Html lang="en">
      <SiteFrame lang="en">
        <div className="flex flex-col gap-8">
          {(['en', 'hi'] as const).map((lang) => (
            <section key={lang} lang={lang} className="flex flex-col gap-3">
              <h1 className="text-display font-semibold">{text[lang].notFound.title}</h1>
              <p className="text-body-l text-ink-600">{text[lang].notFound.body}</p>
              <a
                href={lang === 'hi' ? '/hi' : '/'}
                className="flex min-h-11 items-center font-semibold text-brand-700 underline"
              >
                {text[lang].notFound.home}
              </a>
            </section>
          ))}
        </div>
      </SiteFrame>
    </Html>
  );
}
