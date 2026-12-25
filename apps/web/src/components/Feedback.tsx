'use client';
// Feedback (FR-SET-6), the app's screen for anybody on the website: no account needed. It goes to the
// team by email (cron-feedback) and to the admin panel.
import { ticketNumber } from '@sambhal/shared';
import type { resources } from '@sambhal/shared/i18n';
import { CircleCheck, ImagePlus } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Lang, site } from '@/site';
import { supabase } from '@/supabase';
import { fill, text } from '@/text';
import { ACCEPT, pictureProblem, sendPicture } from './feedbackPicture';
import { Field, input, primary, secondary } from './form';
import { PrintButton } from './PrintButton';
import { panel } from './ui';

type Words = (typeof resources)['en']['translation']['feedback'];
const MAX = 4000;
/** In sessionStorage: the email of somebody sent here by a payment that went wrong, never in the address */
export const CONCERN = 'sambhal.concern';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** "Chrome on Android": enough to look for a fault, nothing that says who */
export function browser(agent: string): string {
  const name =
    [
      [/Edg\//, 'Edge'],
      [/OPR\//, 'Opera'],
      [/SamsungBrowser/, 'Samsung Internet'],
      [/Firefox|FxiOS/, 'Firefox'],
      [/Chrome|CriOS/, 'Chrome'],
      [/Safari/, 'Safari'],
    ].find(([re]) => (re as RegExp).test(agent))?.[1] ?? 'Browser';
  const on =
    [
      [/Android/, 'Android'],
      [/iPhone|iPad/, 'iPhone'],
      [/Windows/, 'Windows'],
      [/Mac OS/, 'Mac'],
      [/Linux/, 'Linux'],
    ].find(([re]) => (re as RegExp).test(agent))?.[1] ?? '';
  return [name, on].filter(Boolean).join(' on ');
}

export function Feedback({ lang, words: w }: { lang: Lang; words: Words }) {
  const t = text[lang].feedback;
  const [kind, setKind] = useState<'bug' | 'issue' | 'idea'>('bug');
  const [place, setPlace] = useState<'app' | 'website'>('app');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{
    message?: string;
    email?: string;
    picture?: string;
    form?: string;
  }>({});
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureLost, setPictureLost] = useState(false);
  const [ticket, setTicket] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');

  // From the plan page: /feedback?about=payment
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('about') !== 'payment') return;
    const email = document.getElementById('email');
    if (email instanceof HTMLInputElement) email.value = sessionStorage.getItem(CONCERN) ?? '';
    sessionStorage.removeItem(CONCERN);
    queueMicrotask(() => {
      setKind('issue');
      setPlace('website');
      setMessage((m) => m || t.payment);
    });
  }, [t]);

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === 'busy') return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const phone = String(form.get('phone') ?? '').trim();
    const wrong: typeof errors = {};
    if (!message.trim()) wrong.message = w.messageError;
    if (email && !EMAIL.test(email)) wrong.email = w.emailError;
    setErrors(wrong);
    if (wrong.message ?? wrong.email) {
      document.getElementById(wrong.message ? 'message' : 'email')?.focus();
      return;
    }
    setState('busy');
    const db = supabase();
    const res = await db?.rpc('send_feedback', {
      kind,
      message,
      reply_email: email || null,
      language: lang,
      place,
      device: place === 'app' ? phone || null : browser(navigator.userAgent),
    });
    if (db && res && !res.error) {
      // The message is in: a picture that fails is said, and never sends the message twice
      setPictureLost(!!picture && !(await sendPicture(db, String(res.data), picture)));
      setPicture(null);
      setTicket(ticketNumber(String(res.data)));
      return setState('done');
    }
    setState('idle');
    setErrors(
      res?.error?.message === 'bad_email'
        ? { email: w.emailError }
        : { form: res?.error?.message === 'too_many' ? t.tooMany : t.failed },
    );
  }

  if (state === 'done') {
    return (
      <div
        className={`${panel} mx-auto flex max-w-[640px] flex-col items-center gap-4 p-8 text-center`}
      >
        <CircleCheck size={48} strokeWidth={1.5} aria-hidden className="text-covered-600" />
        <div role="status" className="flex flex-col gap-2">
          <h1 className="page-title font-semibold">{w.sentTitle}</h1>
          <p className="text-body-l font-normal text-ink-600">{w.sentBody}</p>
          <p className="text-body-l font-semibold">{w.ticket.replace('{{number}}', ticket)}</p>
          <div className="rounded-md bg-surface-2 p-4 text-left">
            <p className="text-label text-ink-600">{t.wrote}</p>
            <p className="whitespace-pre-wrap break-words text-body">{message}</p>
          </div>
          {pictureLost ? <p className="text-body text-expiring-700">{t.pictureNotSent}</p> : null}
        </div>
        <PrintButton label={t.saveCopy} />
        <button
          type="button"
          onClick={() => {
            setMessage('');
            setState('idle');
          }}
          className={`${secondary} print:hidden`}
        >
          {t.another}
        </button>
      </div>
    );
  }

  const pick = <V extends string>(
    label: string,
    name: string,
    value: V,
    set: (v: V) => void,
    options: readonly (readonly [V, string])[],
  ) => (
    <fieldset>
      <legend className="pb-2 text-label font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, words]) => (
          <label
            key={v}
            className={`flex min-h-12 cursor-pointer items-center rounded-pill border px-5 text-label font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600 ${value === v ? 'border-primary bg-primary text-on-primary' : 'border-line-strong bg-surface'}`}
          >
            <input
              type="radio"
              name={name}
              checked={value === v}
              onChange={() => set(v)}
              className="sr-only"
            />
            {words}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="page-title font-semibold">{t.title}</h1>
        <p className="text-body-l font-normal text-ink-600">{t.intro}</p>
      </header>
      <form
        onSubmit={(e) => void send(e)}
        noValidate
        className={`${panel} flex flex-col gap-6 p-5 sm:p-8`}
      >
        {pick(w.about, 'kind', kind, setKind, [
          ['bug', w.bug],
          ['issue', w.issue],
          ['idea', w.idea],
        ])}
        {pick(t.where, 'place', place, setPlace, [
          ['app', t.app],
          ['website', t.website],
        ])}
        <Field id="message" label={w.message} error={errors.message}>
          <textarea
            id="message"
            rows={6}
            required
            maxLength={MAX}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={kind === 'idea' ? undefined : t.placeholder}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? 'message-error' : undefined}
            className={`${input} py-3`}
          />
          <p className="text-right text-caption tabular-nums text-ink-600">
            {fill(w.count.replace('{{count}}', '{n}'), { n: String(message.length) })}
          </p>
        </Field>
        {place === 'app' ? (
          <Field id="phone" label={t.phone}>
            <input
              id="phone"
              name="phone"
              maxLength={80}
              placeholder={t.phoneHint}
              className={input}
            />
          </Field>
        ) : null}
        <Field id="email" label={w.email} error={errors.email}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            className={input}
          />
        </Field>
        {/* Only when there is somewhere to keep it */}
        {site.filesUrl ? (
          <Picture
            file={picture}
            error={errors.picture}
            words={{ ...t, remove: w.removePicture, yours: w.picture }}
            onPick={(file) => {
              const wrong = file && pictureProblem(file);
              setErrors((e) => ({
                ...e,
                picture: wrong ? t[wrong === 'size' ? 'pictureSize' : 'pictureKind'] : undefined,
              }));
              if (!wrong) setPicture(file);
            }}
          />
        ) : null}
        <p className="text-label font-normal text-ink-600">{t.noSecrets}</p>
        {errors.form ? (
          <p role="alert" className="text-body text-expired-700">
            {errors.form}
          </p>
        ) : null}
        <button type="submit" disabled={state === 'busy'} className={`${primary} self-start`}>
          {w.send}
        </button>
      </form>
    </div>
  );
}

function Picture({
  file,
  error,
  words: w,
  onPick,
}: {
  file: File | null;
  error?: string;
  words: Record<'picture' | 'pictureHint' | 'addPicture' | 'remove' | 'yours', string>;
  onPick: (file: File | null) => void;
}) {
  const img = useRef<HTMLImageElement>(null);
  // Read into the page: its rules allow pictures from data, not from blob addresses
  useEffect(() => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (img.current) img.current.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-label font-semibold">{w.picture}</p>
      {file ? (
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-line p-3">
          <img ref={img} alt={w.yours} className="h-24 max-w-40 rounded-md object-contain" />
          <p className="min-w-0 flex-1 text-label font-normal [overflow-wrap:anywhere]">
            {file.name}
          </p>
          <button
            type="button"
            onClick={() => onPick(null)}
            className="min-h-11 text-label font-semibold text-expired-700 underline"
          >
            {w.remove}
          </button>
        </div>
      ) : (
        <label
          className={`${secondary} cursor-pointer self-start has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600`}
        >
          <ImagePlus size={18} aria-hidden />
          {w.addPicture}
          <input
            type="file"
            accept={ACCEPT}
            aria-describedby="picture-hint"
            className="sr-only"
            onChange={(e) => {
              onPick(e.target.files?.[0] ?? null);
              e.target.value = ''; // the same file can be picked again
            }}
          />
        </label>
      )}
      <p id="picture-hint" className="text-label font-normal text-ink-600">
        {w.pictureHint}
      </p>
      {error ? (
        <p role="alert" className="text-label text-expired-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
