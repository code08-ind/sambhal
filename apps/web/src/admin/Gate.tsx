'use client';
// Who may come in: the account's own code by email, then six digits from an authenticator app
// (Designs/Admin - Two-step code). The database checks both again at every question.
import { Loader } from '@/components/Loader';
import type { Factor, Session, SupabaseClient } from '@supabase/supabase-js';
import { ShieldCheck } from 'lucide-react';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { CodeLogIn } from '@/components/CodeLogIn';
import { primary } from '@/components/form';
import { BillMark } from '@/components/home/art';
import type { Lang } from '@/site';
import { fill } from '@/text';
import type { AdminText } from './text';

export function Brand({ t, name }: { t: AdminText; name: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-gradient-to-br from-brand-start to-brand-end text-white">
        <BillMark size={21} />
      </span>
      <span className="text-body-l font-semibold">{name}</span>
      <span className="rounded-pill bg-surface-2 px-2 py-0.5 text-caption font-semibold text-ink-600">
        {t.admin}
      </span>
    </span>
  );
}

type Step =
  | { is: 'loading' | 'stranger' | 'failed' }
  | { is: 'code'; factor: string }
  | { is: 'set-up'; factor: string; qr: string; key: string };

export function Gate({
  db,
  session,
  t,
  lang,
  name,
  onIn,
  onLogOut,
  language,
}: {
  db: SupabaseClient;
  session: Session | null;
  t: AdminText;
  lang: Lang;
  name: string;
  onIn: () => void;
  onLogOut: () => void;
  language: ReactNode;
}) {
  const g = t.gate;
  const user = session?.user.id;
  const [step, setStep] = useState<Step>({ is: 'loading' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'wrong' | 'failed' | null>(null);

  const look = useCallback(async (): Promise<Step> => {
    const member = await db.rpc('admin_is_member');
    if (member.error) return { is: 'failed' };
    if (member.data !== true) return { is: 'stranger' };
    const { data, error: e } = await db.auth.mfa.listFactors();
    if (e) return { is: 'failed' };
    const ready = data.totp[0];
    if (ready) return { is: 'code', factor: ready.id };
    // One that was begun and never finished: its key can't be shown again
    for (const f of data.all as Factor[])
      if (f.status === 'unverified') await db.auth.mfa.unenroll({ factorId: f.id });
    const made = await db.auth.mfa.enroll({ factorType: 'totp', issuer: 'Sambhal' });
    if (made.error) return { is: 'failed' };
    const { qr_code: qr, secret: key } = made.data.totp;
    return { is: 'set-up', factor: made.data.id, qr, key };
  }, [db]);
  const start = useCallback(() => {
    let live = true;
    void look()
      .catch((): Step => ({ is: 'failed' }))
      .then((s) => live && setStep(s));
    return () => {
      live = false;
    };
  }, [look]);
  useEffect(() => (user ? start() : undefined), [user, start]);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || (step.is !== 'code' && step.is !== 'set-up')) return;
    setBusy(true);
    setError(null);
    try {
      const { error: wrong } = await db.auth.mfa.challengeAndVerify({
        factorId: step.factor,
        code,
      });
      if (wrong) {
        setError(wrong.code?.startsWith('mfa_') ? 'wrong' : 'failed');
        setCode('');
      } else {
        const { error: refused } = await db.rpc('admin_enter');
        if (refused) setError('failed');
        else onIn();
      }
    } catch {
      setError('failed');
    }
    setBusy(false);
  };

  let inside: ReactNode;
  if (!session) {
    inside = (
      <div className="w-full">
        <h1 className="sr-only">{`${name} ${t.admin}`}</h1>
        <CodeLogIn lang={lang} title={g.logIn} note={g.note} client={db} onSession={() => {}} />
      </div>
    );
  } else if (step.is === 'code' || step.is === 'set-up') {
    inside = (
      <form
        onSubmit={(e) => void check(e)}
        className="flex w-full flex-col items-center gap-4 text-center"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-pill bg-covered-50 text-covered-600">
          <ShieldCheck size={28} strokeWidth={1.75} aria-hidden />
        </span>
        <h1 className="text-headline font-semibold">{step.is === 'code' ? g.title : g.setUp}</h1>
        <p className="text-body text-ink-600">{step.is === 'code' ? g.body : g.setUpBody}</p>
        {step.is === 'set-up' ? (
          <>
            {/* Big, and white behind it in the dark theme too, or phone cameras can't read it */}
            <img
              src={step.qr}
              alt={g.qr}
              width={320}
              height={320}
              className="h-auto w-full max-w-[20rem] rounded-sm bg-white p-2"
            />
            <p className="text-label text-ink-600">
              {g.byHand}{' '}
              <code className="block select-all break-all font-semibold text-ink-900">
                {step.key}
              </code>
            </p>
          </>
        ) : null}
        {/* One real box, drawn as six: pasting and filling in from the phone work as anywhere */}
        <div className="relative w-full rounded-sm focus-within:outline focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-brand-600">
          <div aria-hidden className="grid grid-cols-6 gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className={`flex h-14 items-center justify-center rounded-sm border bg-surface-2 text-headline font-semibold tabular-nums ${
                  i === code.length ? 'border-brand-600' : 'border-line-strong'
                }`}
              >
                {code[i]}
              </span>
            ))}
          </div>
          <input
            aria-label={g.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="absolute inset-0 h-full w-full cursor-text opacity-0"
          />
        </div>
        {error ? (
          <p role="alert" className="text-body text-expired-700">
            {error === 'wrong' ? g.wrong : t.failed}
          </p>
        ) : null}
        <button type="submit" disabled={busy || code.length !== 6} className={`${primary} w-full`}>
          {g.go}
        </button>
      </form>
    );
  } else if (step.is === 'stranger') {
    inside = (
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-headline font-semibold">{g.notTeam}</h1>
        <p className="break-words text-body text-ink-600">
          {fill(g.notTeamBody, { email: session.user.email ?? session.user.phone ?? '' })}
        </p>
      </div>
    );
  } else if (step.is === 'failed') {
    inside = (
      <div className="flex flex-col items-center gap-4 text-center">
        <p role="alert" className="text-body text-expired-700">
          {t.failed}
        </p>
        <button type="button" className={primary} onClick={() => start()}>
          {t.again}
        </button>
      </div>
    );
  } else {
    inside = <Loader label={t.loading} className="py-6" />;
  }

  return (
    <main className="glow flex flex-1 flex-col items-center justify-center gap-4 p-5">
      <section className="flex w-full max-w-[420px] flex-col items-center gap-5 rounded-lg border border-line bg-surface p-6">
        <Brand t={t} name={name} />
        {inside}
        {session ? (
          <button
            type="button"
            onClick={onLogOut}
            className="min-h-11 text-label font-semibold text-ink-600"
          >
            {g.other}
          </button>
        ) : null}
      </section>
      <p className="text-center text-label text-ink-600">{g.footer}</p>
      {language}
    </main>
  );
}
