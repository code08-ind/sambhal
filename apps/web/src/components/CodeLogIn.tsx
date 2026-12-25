'use client';
// Log in with a code sent by email, or by SMS when the auth server has it on (an account made in the app
// with a phone number may have no email). For accounts made in the app: it never creates one.
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { type FormEvent, useEffect, useState } from 'react';
import { captchaToken } from '@/captcha';
import { authProblem, type AuthProblem } from '@/auth';
import { href, type Lang, site } from '@/site';
import { fill, text } from '@/text';
import { goToGoogle } from '@/google';
import { Field, input, primary, secondary } from './form';
import { GoogleLogo } from './GoogleLogo';
import Link from 'next/link';

const AGAIN_S = 60;

export function CodeLogIn({
  lang,
  title,
  note,
  client,
  onSession,
  google,
  startProblem = null,
}: {
  lang: Lang;
  title: string;
  note?: string;
  client: SupabaseClient;
  /** Runs while the button is still busy; if it fails, the form says so */
  onSession: (session: Session) => void | Promise<void>;
  /** Offer Google too, when the auth server has it on. The page must finish it (finishGoogle). */
  google?: boolean;
  /** Said from the start: how coming back from Google went */
  startProblem?: AuthProblem | null;
}) {
  const t = text[lang].logIn;
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [byPhone, setByPhone] = useState(false);
  const [phoneOn, setPhoneOn] = useState(false);
  const [googleOn, setGoogleOn] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthProblem | null>(startProblem);
  const address = email.trim().toLowerCase();
  const phone = mobileDigits(email);

  useEffect(() => {
    if (!site.supabaseUrl) return;
    let live = true;
    fetch(`${site.supabaseUrl}/auth/v1/settings`, { headers: { apikey: site.supabaseKey ?? '' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { external?: { phone?: boolean; google?: boolean } } | null) => {
        if (!live) return;
        setPhoneOn(b?.external?.phone === true);
        setGoogleOn(b?.external?.google === true);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const run = (work: () => Promise<AuthProblem | null>) => async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setError(await work().catch((): AuthProblem => 'failed'));
    setBusy(false);
  };
  const ask = async (): Promise<AuthProblem | null> => {
    if (byPhone && !phone) return 'phone';
    // The server would say "no account" for something that isn't an address
    if (!byPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return 'email';
    const token = await captchaToken(lang).catch(() => null);
    if (token === null) return 'robot';
    const options = { shouldCreateUser: false, captchaToken: token };
    const { error: e } = await client.auth.signInWithOtp(
      byPhone ? { phone: `+91${phone}`, options } : { email: address, options },
    );
    return e ? authProblem(e, byPhone ? 'phone' : 'email') : null;
  };
  const sendCode = run(async () => {
    const problem = await ask();
    if (!problem) {
      setStep('code');
      setWait(AGAIN_S);
    }
    return problem;
  });
  // The server sends one code a minute to an address
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);
  const again = async () => {
    setBusy(true);
    setCode('');
    const problem = await ask().catch((): AuthProblem => 'failed');
    setError(problem);
    if (!problem) setWait(AGAIN_S);
    setBusy(false);
  };
  const checkCode = run(async () => {
    const { data, error: e } = byPhone
      ? await client.auth.verifyOtp({ phone: `+91${phone}`, token: code.trim(), type: 'sms' })
      : await client.auth.verifyOtp({ email: address, token: code.trim(), type: 'email' });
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
          <h2 className="text-[28px] font-semibold leading-tight">{title}</h2>
          {note ? <p className="text-body text-ink-600">{note}</p> : null}
        </div>
        {google && googleOn ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setError(null);
                void goToGoogle()
                  .catch((): AuthProblem => 'failed')
                  .then((e) => {
                    setError(e);
                    setBusy(false);
                  });
              }}
              className={secondary}
            >
              <GoogleLogo />
              {t.google}
            </button>
            <p className="text-caption text-ink-600">
              {t.googleAgree}{' '}
              <Link href={href(lang, 'terms')} className="underline">
                {text[lang].footer.terms}
              </Link>
              {' · '}
              <Link href={href(lang, 'privacy')} className="underline">
                {text[lang].footer.privacy}
              </Link>
            </p>
            <p className="flex items-center gap-4 text-label font-normal text-ink-600 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              {t.or}
            </p>
          </>
        ) : null}
        {byPhone ? (
          <Field id="phone" label={t.phone}>
            <div className="flex items-center gap-2">
              <span className="text-body font-semibold">+91</span>
              <input
                id="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                maxLength={16}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={input}
              />
            </div>
          </Field>
        ) : (
          <Field id="email" label={t.email}>
            <input
              id="email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
          </Field>
        )}
        {problem}
        <button type="submit" disabled={busy || !address} className={primary}>
          {byPhone ? t.smsCode : t.sendCode}
        </button>
        {phoneOn ? (
          <button
            type="button"
            onClick={() => {
              setByPhone(!byPhone);
              setEmail('');
              setError(null);
            }}
            className="min-h-12 text-label font-semibold text-brand-700"
          >
            {byPhone ? t.useEmail : t.usePhone}
          </button>
        ) : null}
      </form>
    );
  }
  return (
    <form onSubmit={(e) => void checkCode(e)} className="flex flex-col gap-5">
      <p role="status" className="text-body">
        {fill(t.codeSent, {
          email: byPhone && phone ? `+91 ${phone.slice(0, 5)} ${phone.slice(5)}` : email.trim(),
        })}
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
        disabled={busy || wait > 0}
        onClick={() => void again()}
        className="min-h-12 text-label font-semibold text-brand-700 disabled:font-normal disabled:text-ink-600"
      >
        {wait > 0 ? fill(t.againIn, { seconds: String(wait) }) : t.again}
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
        {byPhone ? t.otherPhone : t.otherEmail}
      </button>
    </form>
  );
}

/** The 10 digits of an Indian mobile number, as the app takes it (apps/mobile/src/auth/phoneCode.ts) */
export function mobileDigits(input: string): string | null {
  let d = input.replace(/[\s()-]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (/^91\d{10}$/.test(d)) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}
