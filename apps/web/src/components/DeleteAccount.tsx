'use client';
// Delete account without the app (Designs/Web - Delete account; FR-WEB-1, FR-SET-2; the Play Store
// asks for this page): log in with a code, hand over a family vault, type DELETE, confirm.
import { Trash2, TriangleAlert } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { href, type Lang, site } from '@/site';
import { supabase } from '@/supabase';
import { fill, text } from '@/text';

interface Vault {
  id: string;
  name: string;
  others: { id: string; name: string }[];
}
type ErrorKey = keyof (typeof text)['en']['remove']['errors'];

function authError(e: { code?: string; status?: number }): ErrorKey {
  if (e.code === 'otp_disabled' || e.code === 'user_not_found') return 'noAccount';
  if (e.code === 'otp_expired' || e.code === 'invalid_credentials') return 'code';
  if (e.code?.startsWith('over_') || e.status === 429) return 'tooMany';
  if (e.code === 'email_address_invalid' || e.code === 'validation_failed') return 'email';
  return 'failed';
}

/** The family vault this person owns with others in it, who are offered as the next owner */
async function ownedVault(userId: string): Promise<Vault | null> {
  const client = supabase()!;
  const { data: vault } = await client
    .from('vaults')
    .select('id, name')
    .eq('kind', 'family')
    .eq('owner_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (!vault) return null;
  const { data: members } = await client
    .from('vault_members')
    .select('user_id, role')
    .eq('vault_id', vault.id)
    .neq('user_id', userId)
    .is('deleted_at', null)
    // The order the server uses when nobody is chosen: admins first, then who joined first
    .order('role')
    .order('joined_at');
  if (!members?.length) return null;
  const ids = members.map((m) => m.user_id as string);
  const { data: people } = await client.from('profiles').select('id, display_name').in('id', ids);
  const names = new Map((people ?? []).map((p) => [p.id as string, p.display_name as string]));
  return { ...vault, others: ids.map((id) => ({ id, name: names.get(id) ?? '…' })) };
}

const input =
  'min-h-14 w-full rounded-md border border-line-strong bg-surface-2 px-4 text-body text-ink-900';
const primary =
  'min-h-12 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary disabled:opacity-40';

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

export function DeleteAccount({ lang }: { lang: Lang }) {
  const t = text[lang].remove;
  const [step, setStep] = useState<'email' | 'code' | 'confirm' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [vault, setVault] = useState<Vault | null>(null);
  const [heir, setHeir] = useState('');
  const [typed, setTyped] = useState('');
  const [sure, setSure] = useState(false);
  const [eraseBy, setEraseBy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const ready = typed.trim() === 'DELETE' && sure;

  /** Runs one step; what it returns is the error to show */
  const run = (work: () => Promise<ErrorKey | null>) => async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setError(await work().catch((): ErrorKey => 'failed'));
    setBusy(false);
  };

  const sendCode = run(async () => {
    const { error: e } = await supabase()!.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: false },
    });
    if (e) return authError(e);
    setStep('code');
    return null;
  });
  const checkCode = run(async () => {
    const { data, error: e } = await supabase()!.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    if (e) return authError(e);
    if (!data.session) return 'failed';
    const owned = await ownedVault(data.session.user.id);
    setToken(data.session.access_token);
    setVault(owned);
    setHeir(owned?.others[0]?.id ?? '');
    setStep('confirm');
    return null;
  });
  const remove = run(async () => {
    if (!ready) return null;
    if (vault && heir) {
      const { error: e } = await supabase()!.rpc('vault_member_update', {
        v: vault.id,
        member: heir,
        new_role: 'owner',
      });
      if (e) return 'failed';
      setVault(null); // handed over: a second try must not do it again
    }
    const res = await fetch(`${site.supabaseUrl}/functions/v1/account-delete`, {
      method: 'POST',
      headers: {
        apikey: site.supabaseKey!,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    if (!res.ok) return 'failed';
    const { erase_by } = (await res.json()) as { erase_by: string };
    setEraseBy(
      new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
        dateStyle: 'long',
        timeZone: 'UTC',
        numberingSystem: 'latn',
      }).format(new Date(erase_by)),
    );
    setToken('');
    setStep('done');
    return null;
  });

  const problem = error ? (
    <p role="alert" className="text-body text-expired-700">
      {t.errors[error]}
    </p>
  ) : null;
  const canUse = site.supabaseUrl && site.supabaseKey;

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-4">
        <span className="self-start rounded-pill bg-expired-50 p-4 text-expired-700">
          <Trash2 size={24} aria-hidden />
        </span>
        <h1 className="text-display font-semibold">{t.title}</h1>
        <p className="text-body text-ink-600">
          {t.intro} {t.cantLogIn}{' '}
          <a href={`mailto:${site.contact}`} className="font-semibold text-brand-700 underline">
            {site.contact}
          </a>
        </p>
        <ol className="flex flex-col gap-4 rounded-lg bg-surface p-6">
          {t.steps.map((s, i) => (
            <li key={s} className="flex gap-4 text-body">
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-surface-2 text-label font-semibold"
              >
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
      </div>

      {canUse ? (
        <div className="rounded-lg bg-surface p-6">
          {step === 'email' ? (
            <form onSubmit={(e) => void sendCode(e)} noValidate className="flex flex-col gap-5">
              <h2 className="text-title font-semibold">{t.logIn}</h2>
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
              <button type="submit" disabled={busy || !email.trim()} className={primary}>
                {t.sendCode}
              </button>
            </form>
          ) : step === 'code' ? (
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
          ) : step === 'confirm' ? (
            <form onSubmit={(e) => void remove(e)} className="flex flex-col gap-5">
              <p className="text-body text-ink-600">
                {fill(t.signedInAs, { email: email.trim() })}
              </p>
              {vault ? (
                <div className="flex flex-col gap-3 rounded-md bg-expiring-50 p-4">
                  <p className="flex gap-3 text-body text-expiring-700">
                    <TriangleAlert size={20} aria-hidden className="mt-0.5 shrink-0" />
                    {fill(t.owner, { vault: vault.name })}
                  </p>
                  <Field id="heir" label={t.newOwner}>
                    <select
                      id="heir"
                      value={heir}
                      onChange={(e) => setHeir(e.target.value)}
                      className={input}
                    >
                      {vault.others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              ) : null}
              <p className="rounded-md bg-surface-2 p-4 text-body">{t.copyFirst}</p>
              <Field id="typed" label={t.type}>
                <input
                  id="typed"
                  autoCapitalize="characters"
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className={input}
                />
              </Field>
              <label className="flex min-h-11 items-center gap-3 text-body">
                <input
                  type="checkbox"
                  checked={sure}
                  onChange={(e) => setSure(e.target.checked)}
                  className="h-5 w-5 accent-brand-600"
                />
                {t.understand}
              </label>
              {problem}
              <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-5">
                <a
                  href={href(lang, '')}
                  className="flex min-h-12 items-center rounded-pill border border-line px-6 text-label font-semibold"
                >
                  {t.cancel}
                </a>
                <button
                  type="submit"
                  disabled={!ready || busy}
                  className="min-h-12 rounded-pill bg-expired-50 px-6 text-label font-semibold text-expired-700 disabled:opacity-40"
                >
                  {t.confirm}
                </button>
              </div>
            </form>
          ) : (
            <div role="status" className="flex flex-col gap-3">
              <h2 className="text-title font-semibold">{t.doneTitle}</h2>
              <p className="text-body">{fill(t.done, { date: eraseBy })}</p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
