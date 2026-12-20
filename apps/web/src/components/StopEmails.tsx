'use client';
// "Stop these emails" in the monthly summary. The token comes after the #, so it never reaches a server
// log; and it takes a press, because mail scanners open every link.
import { useState, useSyncExternalStore } from 'react';
import type { Lang } from '@/site';
import { supabase } from '@/supabase';
import { text } from '@/text';

export function StopEmails({ lang }: { lang: Lang }) {
  const t = text[lang].stopEmails;
  const token = useSyncExternalStore(
    (changed) => {
      window.addEventListener('hashchange', changed);
      return () => window.removeEventListener('hashchange', changed);
    },
    () => window.location.hash.slice(1),
    () => null, // not known while the page is built
  );
  const [state, setState] = useState<'ask' | 'busy' | 'done' | 'bad' | 'failed'>('ask');
  const bad = state === 'bad' || (token !== null && !/^[0-9a-f]{48}$/.test(token));

  async function stop() {
    setState('busy');
    const db = supabase();
    const res = db ? await db.rpc('digest_stop', { token }) : null;
    setState(!res || res.error ? 'failed' : res.data ? 'done' : 'bad');
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-6 rounded-lg bg-surface p-8">
      <h1 className="text-display font-semibold">{state === 'done' ? t.doneTitle : t.title}</h1>
      <p role="status" className="text-body-l text-ink-600">
        {state === 'done' ? t.done : bad ? t.bad : t.body}
      </p>
      {state === 'failed' ? (
        <p role="alert" className="text-body text-expired-700">
          {t.failed}
        </p>
      ) : null}
      {bad || state === 'done' ? null : (
        <button
          type="button"
          disabled={state === 'busy' || token === null}
          onClick={() => void stop()}
          className="min-h-14 rounded-pill bg-primary px-6 text-body-l font-semibold text-on-primary disabled:opacity-60"
        >
          {t.stop}
        </button>
      )}
    </div>
  );
}
