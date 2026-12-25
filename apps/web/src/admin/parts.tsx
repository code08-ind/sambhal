'use client';
// Small pieces the panel's screens share
import { Loader } from '@/components/Loader';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { Lang } from '@/site';
import { fill } from '@/text';
import { type Period, PERIODS } from './numbers';
import type { AdminText } from './text';

/** Why the database said no: its error code, and the word it was raised with */
export class Refused extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Panel {
  db: SupabaseClient;
  t: AdminText;
  lang: Lang;
  /** Asks the database; goes back to the code screen when it wants a new code */
  call: <T>(fn: string, args?: object) => Promise<T>;
  /** Says something short at the bottom of the page */
  say: (what: string) => void;
}
const Ctx = createContext<Panel | null>(null);
export const PanelProvider = Ctx.Provider;
export function usePanel(): Panel {
  const p = useContext(Ctx);
  if (!p) throw new Error('Outside the panel');
  return p;
}

/** Reads one thing, and again when `args` change or `reload` is called */
export function useAsk<T>(fn: string, args?: object) {
  const { call } = usePanel();
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const key = JSON.stringify(args ?? {});
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await call<T>(fn, JSON.parse(key) as object);
      if (mine !== latest.current) return; // a newer one is on its way
      setData(next);
      setFailed(false);
    } catch {
      if (mine === latest.current) setFailed(true);
    }
  }, [call, fn, key]);
  useEffect(() => {
    void Promise.resolve().then(reload);
    return () => void latest.current++;
  }, [reload]);
  return { data, failed, reload };
}

export const card = 'rounded-lg border border-line bg-surface p-5';
export const box =
  'min-h-11 w-full rounded-sm border border-line-strong bg-surface-2 px-3 py-2 text-body text-ink-900';
export const dark =
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-pill bg-primary px-6 text-label font-semibold text-on-primary disabled:bg-line disabled:text-ink-600';
export const light =
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-line bg-surface px-5 text-label font-semibold disabled:opacity-40';
export const plain =
  'min-h-11 px-2 text-label font-semibold text-ink-600 underline-offset-4 hover:underline';
export const th = 'pb-3 pr-4 text-left text-caption font-semibold text-ink-600';
export const td = 'py-3 pr-4 text-label';

export function Heading({
  title,
  about,
  children,
}: {
  title: string;
  about?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 id="admin-title" tabIndex={-1} className="text-display font-semibold outline-none">
          {title}
        </h1>
        {about ? <p className="text-body text-ink-600">{about}</p> : null}
      </div>
      {children}
    </header>
  );
}

/** Loading, or why there is nothing */
export function Waiting({ failed, reload }: { failed: boolean; reload: () => Promise<void> }) {
  const { t } = usePanel();
  if (!failed) return <Loader label={t.loading} />;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Problem>{t.failed}</Problem>
      <button type="button" className={light} onClick={() => void reload()}>
        {t.again}
      </button>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-body text-expired-700">
      {children}
    </p>
  );
}

export function Pills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, words]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={`min-h-10 rounded-pill border px-4 text-label font-semibold ${
            v === value
              ? 'border-primary bg-primary text-on-primary'
              : 'border-line bg-surface text-ink-600'
          }`}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <Search
        size={16}
        aria-hidden
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-600"
      />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded-pill border border-line-strong bg-surface pl-10 pr-4 text-label text-ink-900 placeholder:text-ink-600"
      />
    </div>
  );
}

const tones = {
  green: 'bg-covered-50 text-covered-600',
  amber: 'bg-expiring-50 text-expiring-700',
  red: 'bg-expired-50 text-expired-700',
  grey: 'bg-surface-2 text-ink-600',
};
export function Chip({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  return (
    <span
      className={`inline-block w-fit whitespace-nowrap rounded-pill px-2 py-0.5 text-caption font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export const PAGE = 50;
export function Pager({
  skip,
  total,
  onSkip,
}: {
  skip: number;
  total: number;
  onSkip: (n: number) => void;
}) {
  const { t } = usePanel();
  const round =
    'flex h-11 w-11 items-center justify-center rounded-pill border border-line bg-surface disabled:opacity-40';
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-label tabular-nums text-ink-600">
        {fill(t.range, {
          from: String(Math.min(skip + 1, total)),
          to: String(Math.min(skip + PAGE, total)),
          total: String(total),
        })}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={t.back}
          disabled={skip === 0}
          onClick={() => onSkip(Math.max(0, skip - PAGE))}
          className={round}
        >
          <ChevronLeft size={18} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t.next}
          disabled={skip + PAGE >= total}
          onClick={() => onSkip(skip + PAGE)}
          className={round}
        >
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function Labelled({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-caption font-semibold text-ink-600">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-caption text-ink-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Asks before something that can't be undone. The browser's own dialog keeps the keyboard inside. */
export function Ask({
  title,
  body,
  yes,
  danger,
  onYes,
  onClose,
}: {
  title: string;
  body?: string;
  yes: string;
  danger?: boolean;
  onYes: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = usePanel();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="ask-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[420px] max-w-[calc(100vw-40px)] rounded-lg border border-line bg-surface p-6 text-ink-900 backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4">
        <h2 id="ask-title" className="break-words text-headline font-semibold">
          {title}
        </h2>
        {body ? <p className="text-body text-ink-600">{body}</p> : null}
        {failed ? <Problem>{t.failed}</Problem> : null}
        <div className="flex justify-end gap-3">
          <button type="button" className={light} disabled={busy} onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={busy}
            className={danger ? `${light} text-expired-700` : dark}
            onClick={() => {
              setBusy(true);
              setFailed(false);
              void onYes()
                .then(onClose)
                .catch(() => {
                  setFailed(true);
                  setBusy(false);
                });
            }}
          >
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function PeriodPills({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const { t } = usePanel();
  return (
    <Pills
      label={t.period.label}
      value={value}
      options={PERIODS.map((p) => [p, t.period[p]] as const)}
      onChange={onChange}
    />
  );
}

/** One number, and what it means */
export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={`${card} flex min-w-0 flex-col gap-2`}>
      <h2 className="text-label font-medium text-ink-600">{label}</h2>
      <p className="break-words text-display font-semibold tabular-nums">{value}</p>
      {note ? <p className="text-caption text-ink-600">{note}</p> : null}
    </div>
  );
}
