'use client';
// Search what the app does, from any page and the dashboard. An answer opens in the box itself, so nobody
// loses their place. The text is fetched when the box opens (src/docs), not with every page.
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { find } from '@/docs/search';
import type { Group, Topic, TopicId } from '@/docs/types';
import { href, type Lang } from '@/site';
import { fill, text } from '@/text';
import { TopicBody } from './TopicBody';

const POPULAR: TopicId[] = ['add-bill', 'claim', 'renewals', 'family-vault', 'backup', 'plans'];
interface Docs {
  groups: readonly Group[];
  find: typeof find;
}
const load = async (lang: Lang): Promise<Docs> => {
  const [{ groups }, search] = await Promise.all([
    lang === 'hi' ? import('@/docs/hi') : import('@/docs/en'),
    import('@/docs/search'),
  ]);
  return { groups, find: search.find };
};

/** `wide`: the big box on the Docs page. `keys`: opens with Ctrl K, ⌘K or /; for one on each page. */
export function DocsSearch({ lang, wide, keys }: { lang: Lang; wide?: boolean; keys?: boolean }) {
  const t = text[lang].docs;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!keys) return;
    const press = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      const asked =
        (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) ||
        (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey);
      // Not over a question that is open already
      if (!asked || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setOpen(true);
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [keys]);
  return (
    <>
      {wide ? (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="flex min-h-14 w-full max-w-[640px] items-center gap-3 rounded-pill border border-line-strong bg-surface px-5 text-left text-body text-ink-600 print:hidden"
        >
          <Search size={20} aria-hidden className="shrink-0" />
          {t.ask}
        </button>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          title={t.search}
          onClick={() => setOpen(true)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill border border-line bg-surface text-ink-600 hover:text-ink-900"
        >
          <Search size={20} aria-hidden />
          <span className="sr-only">{t.search}</span>
        </button>
      )}
      {open ? <Box lang={lang} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Box({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = text[lang].docs;
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [docs, setDocs] = useState<Docs | null>(null);
  const [failed, setFailed] = useState(false);
  const [typed, setTyped] = useState('');
  const [topic, setTopic] = useState<Topic | null>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    input.current?.focus();
    // The page behind stays where it is
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = overflow;
      d?.close();
    };
  }, []);
  useEffect(() => {
    let over = false;
    load(lang).then(
      (d) => over || setDocs(d),
      () => over || setFailed(true),
    );
    return () => void (over = true);
  }, [lang]);
  // Keyboards and screen readers go where the eyes do
  const was = useRef<Topic | null>(null);
  useEffect(() => {
    if (topic) back.current?.focus();
    else if (was.current) input.current?.focus();
    was.current = topic;
  }, [topic]);

  const asked = typed.trim() !== '';
  const all = docs?.groups.flatMap((g) => g.topics) ?? [];
  const list = !docs
    ? []
    : asked
      ? docs.find(docs.groups, typed)
      : POPULAR.flatMap((id) => all.find((x) => x.id === id) ?? []);
  const groupOf = (x: Topic) => docs?.groups.find((g) => g.topics.includes(x))?.title;
  /** Up and down go through the results, as in any search box */
  const move = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = [...(ref.current?.querySelectorAll<HTMLElement>('[data-result]') ?? [])];
    if (!rows.length) return;
    e.preventDefault();
    const next =
      rows.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) input.current?.focus();
    else rows[Math.min(next, rows.length - 1)]?.focus();
  };

  return (
    <dialog
      ref={ref}
      aria-label={t.search}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Pressing outside the box closes it
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="search-box mx-auto mb-auto mt-[max(12px,8vh)] w-[620px] max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border border-line bg-surface p-0 text-ink-900 backdrop:bg-black/40"
    >
      <div className="flex max-h-[min(640px,84dvh)] flex-col">
        {topic ? (
          <div className="flex items-center justify-between gap-2 border-b border-line p-2">
            <button
              ref={back}
              type="button"
              onClick={() => setTopic(null)}
              className="flex min-h-11 items-center gap-2 rounded-pill px-3 text-label font-semibold text-ink-600"
            >
              <ArrowLeft size={18} aria-hidden />
              {t.back}
            </button>
            <Close label={t.close} onClose={onClose} />
          </div>
        ) : (
          <div className="flex items-center gap-2 border-b border-line p-2 pl-5">
            <Search size={20} aria-hidden className="shrink-0 text-ink-600" />
            <input
              ref={input}
              // Not type="search": there Esc empties the box, and the browser adds its own cross
              type="text"
              role="searchbox"
              inputMode="search"
              aria-label={t.search}
              placeholder={t.ask}
              value={typed}
              autoComplete="off"
              enterKeyHint="search"
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing && asked && list[0])
                  setTopic(list[0]);
                else move(e);
              }}
              className="min-h-12 w-full min-w-0 bg-transparent text-body-l outline-none placeholder:text-ink-600"
            />
            <Close label={t.close} onClose={onClose} />
          </div>
        )}
        {topic ? (
          <div className="flex flex-col gap-4 overflow-y-auto p-5 sm:p-6">
            <h2 className="text-headline font-semibold">{topic.title}</h2>
            <TopicBody topic={topic} lang={lang} />
          </div>
        ) : (
          <div className="overflow-y-auto p-2" onKeyDown={move}>
            <p
              role="status"
              className="px-3 pb-1 pt-2 text-caption font-semibold text-ink-600 [overflow-wrap:anywhere]"
            >
              {failed
                ? t.failed
                : !docs
                  ? '\u00a0'
                  : !asked
                    ? t.popular
                    : !list.length
                      ? fill(t.none, { what: typed.trim() })
                      : fill(list.length === 1 ? t.found.one : t.found.other, {
                          count: String(list.length),
                        })}
            </p>
            <ul>
              {list.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    data-result
                    onClick={() => setTopic(x)}
                    className="flex w-full items-center gap-3 rounded-md px-3 py-3 text-left hover:bg-surface-2 focus-visible:bg-surface-2"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-caption text-ink-600">{groupOf(x)}</span>
                      <span className="text-body font-semibold">{x.title}</span>
                      <span className="line-clamp-2 text-label font-normal text-ink-600">
                        {x.about}
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-600" />
                  </button>
                </li>
              ))}
            </ul>
            {asked ? null : <p className="px-3 py-2 text-caption text-ink-600">{t.example}</p>}
          </div>
        )}
        <div className="border-t border-line p-2">
          <Link
            href={`${href(lang, 'docs')}${topic ? `#${topic.id}` : ''}`}
            onClick={onClose}
            className="inline-flex min-h-11 items-center px-3 text-label font-semibold text-brand-700"
          >
            {topic ? t.open : t.all}
          </Link>
        </div>
      </div>
    </dialog>
  );
}

function Close({ label, onClose }: { label: string; onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClose}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-ink-600 hover:text-ink-900"
    >
      <X size={20} aria-hidden />
    </button>
  );
}
