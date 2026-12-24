'use client';
import { type FormEvent, useState } from 'react';
import type { Lang } from '@/site';
import { supabase } from '@/supabase';
import { text } from '@/text';

export function Waitlist({ lang }: { lang: Lang }) {
  const t = text[lang].waitlist;
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const client = supabase();
    if (!client || state === 'busy') return;
    const email = String(new FormData(e.currentTarget).get('email') ?? '');
    setState('busy');
    setError(null);
    const { error: failed } = await client.rpc('join_waitlist', { email, language: lang });
    if (failed) setError(failed.message === 'bad_email' ? t.badEmail : t.failed);
    setState(failed ? 'idle' : 'done');
  }

  if (state === 'done') {
    return (
      <p role="status" className="text-body-l font-semibold">
        {t.done}
      </p>
    );
  }
  return (
    <form onSubmit={(e) => void join(e)} noValidate className="flex w-full flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-lg border border-line-strong bg-surface p-1.5 shadow-1 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600 sm:flex-row sm:rounded-pill">
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          maxLength={254}
          aria-label={t.email}
          aria-describedby="waitlist-note"
          aria-invalid={error !== null}
          placeholder={t.email}
          className="min-h-12 min-w-0 flex-1 rounded-pill bg-transparent px-5 text-body text-ink-900 outline-none placeholder:text-ink-600"
        />
        <button
          type="submit"
          disabled={state === 'busy'}
          className="min-h-12 shrink-0 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary disabled:opacity-60"
        >
          {t.join}
        </button>
      </div>
      <p
        id="waitlist-note"
        role={error ? 'alert' : undefined}
        className={`text-label font-normal ${error ? 'text-expired-700' : 'text-ink-600'}`}
      >
        {error ?? t.note}
      </p>
    </form>
  );
}
