'use client';
// The menu of the Docs page: beside the text, or one row that opens on a phone. The part being read
// is marked, and the mark follows the scrolling.
import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Part {
  id: string;
  title: string;
}

/** The last part whose title has reached the upper third of the window; at the page's end, the last */
function useReading(parts: readonly Part[]) {
  const [now, setNow] = useState(parts[0]!.id);
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const end = window.scrollY + window.innerHeight >= document.body.scrollHeight - 2;
      const passed = parts.filter(
        (p) =>
          (document.getElementById(p.id)?.getBoundingClientRect().top ?? Infinity) <=
          window.innerHeight * 0.3,
      );
      setNow((end && window.scrollY > 0 ? parts.at(-1) : (passed.at(-1) ?? parts[0]))!.id);
    };
    const soon = () => {
      frame ||= requestAnimationFrame(look);
    };
    soon();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
    };
  }, [parts]);
  return now;
}

export function DocsNav({
  parts,
  title,
  label,
}: {
  parts: readonly Part[];
  title: string;
  label: string;
}) {
  const now = useReading(parts);
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);

  const list = (
    <ul className="flex flex-col gap-1">
      {parts.map((p) => (
        <li key={p.id}>
          <a
            href={`#${p.id}`}
            aria-current={p.id === now ? 'true' : undefined}
            onClick={close}
            className={`flex min-h-11 items-center rounded-sm px-3 py-1.5 text-body transition-colors duration-200 motion-reduce:transition-none md:min-h-9 ${
              p.id === now
                ? 'bg-brand-50 font-semibold text-brand-700'
                : 'text-ink-600 hover:bg-surface-2 hover:text-ink-900'
            }`}
          >
            {p.title}
          </a>
        </li>
      ))}
    </ul>
  );
  const small = 'text-caption font-semibold uppercase tracking-wider text-ink-600';
  return (
    <>
      {/* The site's header can take two rows on a tablet */}
      <nav
        aria-label={label}
        className="hidden print:hidden md:sticky md:top-[143px] md:block md:max-h-[calc(100vh-159px)] md:overflow-y-auto lg:top-24 lg:max-h-[calc(100vh-7rem)]"
      >
        <p className={`${small} px-3 pb-3`}>{title}</p>
        {list}
      </nav>
      {/* Under the site's header, which stays in place from 380px */}
      <nav
        aria-label={label}
        className="sticky top-2 z-[5] mb-8 print:hidden min-[380px]:top-[77px] md:hidden"
      >
        <details
          ref={menu}
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !menu.current?.open) return;
            close();
            menu.current.querySelector('summary')?.focus();
          }}
          className="group rounded-md border border-line bg-surface shadow-1"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 [&::-webkit-details-marker]:hidden">
            <span className={small}>{title}</span>
            <span className="min-w-0 flex-1 truncate text-body font-semibold">
              {parts.find((p) => p.id === now)?.title}
            </span>
            <ChevronDown
              size={18}
              aria-hidden
              className="shrink-0 text-ink-600 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="max-h-[60vh] overflow-y-auto border-t border-line p-2">{list}</div>
        </details>
      </nav>
    </>
  );
}
