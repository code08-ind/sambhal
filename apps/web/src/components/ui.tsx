import type { ReactNode } from 'react';

export const panel = 'rounded-lg border border-line bg-surface';

/** The square behind an icon */
export function IconTile({
  children,
  tone = 'brand',
}: {
  children: ReactNode;
  tone?: 'brand' | 'danger';
}) {
  return (
    <span
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-md ${
        tone === 'danger' ? 'bg-expired-50 text-expired-700' : 'bg-brand-50 text-brand-700'
      }`}
    >
      {children}
    </span>
  );
}

/** A page that says one thing, and offers what to do next */
export function Notice({
  icon,
  title,
  lang,
  children,
}: {
  icon: ReactNode;
  title: string;
  lang?: string;
  children: ReactNode;
}) {
  return (
    <section
      lang={lang}
      className={`${panel} mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 px-6 py-10 text-center shadow-1 sm:px-10 md:py-12`}
    >
      <IconTile>{icon}</IconTile>
      <h1 className="page-title font-semibold">{title}</h1>
      {children}
    </section>
  );
}
