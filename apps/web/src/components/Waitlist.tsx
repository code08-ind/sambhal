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
    <form onSubmit={(e) => void join(e)} noValidate className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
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
          className="min-h-12 min-w-0 flex-1 basis-56 rounded-pill border border-white/60 bg-black/20 px-5 text-body text-white placeholder:text-white"
        />
        <button
          type="submit"
          disabled={state === 'busy'}
          className="min-h-12 grow rounded-pill bg-white px-6 sm:grow-0 text-label font-semibold text-[#111214] disabled:opacity-60"
        >
          {t.join}
        </button>
      </div>
      <p id="waitlist-note" role={error ? 'alert' : undefined} className="text-body">
        {error ?? t.note}
      </p>
    </form>
  );
}
