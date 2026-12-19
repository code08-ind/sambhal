'use client';
// Log in with a code sent by email, for accounts made in the app (it never creates one)
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { type FormEvent, useState } from 'react';
import { authProblem, type AuthProblem } from '@/auth';
import type { Lang } from '@/site';
import { fill, text } from '@/text';
import { Field, input, primary } from './form';

export function CodeLogIn({
  lang,
  title,
  note,
  client,
  onSession,
}: {
  lang: Lang;
  title: string;
  note?: string;
  client: SupabaseClient;
  /** Runs while the button is still busy; if it fails, the form says so */
  onSession: (session: Session) => void | Promise<void>;
}) {
  const t = text[lang].logIn;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthProblem | null>(null);
  const address = email.trim().toLowerCase();

  const run = (work: () => Promise<AuthProblem | null>) => async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setError(await work().catch((): AuthProblem => 'failed'));
    setBusy(false);
  };
  const sendCode = run(async () => {
    // The server would say "no account" for something that isn't an address
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return 'email';
    const { error: e } = await client.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: false },
    });
    if (e) return authProblem(e);
    setStep('code');
    return null;
  });
  const checkCode = run(async () => {
    const { data, error: e } = await client.auth.verifyOtp({
      email: address,
      token: code.trim(),
      type: 'email',
    });
    if (e) return authProblem(e);
    if (!data.session) return 'failed';
    await onSession(data.session);
    return null;
  });

  const problem = error ? (
    <p role="alert" className="text-body text-expired-700">
      {t.errors[error]}
    </p>
  ) : null;

  if (step === 'email') {
    return (
      <form onSubmit={(e) => void sendCode(e)} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-title font-semibold">{title}</h2>
          {note ? <p className="text-body text-ink-600">{note}</p> : null}
        </div>
        <Field id="email" label={t.email}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </Field>
        {problem}
        <button type="submit" disabled={busy || !address} className={primary}>
          {t.sendCode}
        </button>
      </form>
    );
  }
  return (
    <form onSubmit={(e) => void checkCode(e)} className="flex flex-col gap-5">
      <p role="status" className="text-body">
        {fill(t.codeSent, { email: email.trim() })}
      </p>
      <Field id="code" label={t.code}>
        <input
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className={`${input} tracking-[0.4em]`}
        />
      </Field>
      {problem}
      <button type="submit" disabled={busy || code.length !== 6} className={primary}>
        {t.check}
      </button>
      <button
        type="button"
        onClick={() => {
          setStep('email');
          setCode('');
          setError(null);
        }}
        className="min-h-12 text-label font-semibold text-brand-700"
      >
        {t.otherEmail}
      </button>
    </form>
  );
}
