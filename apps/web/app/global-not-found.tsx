import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import { primary } from '@/components/form';
import { Html, SiteFrame } from '@/components/Shell';
import { Notice } from '@/components/ui';
import { text } from '@/text';
import './globals.css';

export const metadata: Metadata = { title: `${text.en.notFound.title} · ${text.en.name}` };

/** One page for both languages: an unknown address has no language */
export default function NotFound() {
  return (
    <Html lang="en">
      <SiteFrame lang="en">
        <div className="grid gap-4 md:grid-cols-2">
          {(['en', 'hi'] as const).map((lang) => (
            <Notice
              key={lang}
              lang={lang}
              icon={<SearchX size={26} aria-hidden />}
              title={text[lang].notFound.title}
            >
              <p className="text-body-l font-normal text-ink-600">{text[lang].notFound.body}</p>
              <a href={lang === 'hi' ? '/hi' : '/'} className={`${primary} flex items-center`}>
                {text[lang].notFound.home}
              </a>
            </Notice>
          ))}
        </div>
      </SiteFrame>
    </Html>
  );
}
