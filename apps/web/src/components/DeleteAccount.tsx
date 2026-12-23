'use client';
// Delete account without the app (Designs/Web - Delete account; FR-WEB-1, FR-SET-2; the Play Store
// asks for this page): log in with a code, hand over a family vault, type DELETE, confirm.
import { localToday } from '@sambhal/shared';
import { Trash2, TriangleAlert } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { href, type Lang, site } from '@/site';
import { supabase } from '@/supabase';
import { fill, text } from '@/text';
import { CodeLogIn } from './CodeLogIn';
import { Field, input } from './form';
import { IconTile } from './ui';

interface Vault {
  id: string;
  name: string;
  others: { id: string; name: string }[];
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

export function DeleteAccount({ lang }: { lang: Lang }) {
  const t = text[lang].remove;
  const [step, setStep] = useState<'logIn' | 'confirm' | 'done'>('logIn');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [vault, setVault] = useState<Vault | null>(null);
  const [heir, setHeir] = useState('');
  const [typed, setTyped] = useState('');
  const [sure, setSure] = useState(false);
  const [eraseBy, setEraseBy] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [userId, setUserId] = useState('');
  const [copying, setCopying] = useState<'busy' | 'failed' | null>(null);
  const ready = typed.trim() === 'DELETE' && sure;

  async function remove(e: FormEvent) {
    e.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setFailed(!(await tryRemove().catch(() => false)));
    setBusy(false);
  }

  async function tryRemove(): Promise<boolean> {
    if (vault && heir) {
      const { error: e } = await supabase()!.rpc('vault_member_update', {
        v: vault.id,
        member: heir,
        new_role: 'owner',
      });
      if (e) return false;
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
    if (!res.ok) return false;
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
    return true;
  }

  const client = supabase();

  async function copy() {
    setCopying('busy');
    try {
      // Only for those who ask: the dashboard's code isn't in this page
      const [{ load, toItems }, { exportCsv }] = await Promise.all([
        import('@/dash/data'),
        import('@/dash/exportCsv'),
      ]);
      const today = localToday();
      const data = await load(client!, userId);
      const url = URL.createObjectURL(
        new Blob([exportCsv(toItems(data, today), data.renewals)], {
          type: 'text/csv;charset=utf-8',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `${t.copyName} ${today}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setCopying(null);
    } catch {
      setCopying('failed');
    }
  }

  return (
    <div className="grid items-start gap-8 md:grid-cols-2 md:gap-12">
      <div className="flex flex-col gap-4">
        <IconTile tone="danger">
          <Trash2 size={24} aria-hidden />
        </IconTile>
        <h1 className="page-title font-semibold">{t.title}</h1>
        <p className="text-body text-ink-600">
          {t.intro} {t.cantLogIn}{' '}
          <a href={`mailto:${site.contact}`} className="font-semibold text-brand-700 underline">
            {site.contact}
          </a>
        </p>
        <ol className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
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

      {client ? (
        <div className="rounded-lg border border-line bg-surface p-6 shadow-1 md:p-8">
          {step === 'logIn' ? (
            <CodeLogIn
              lang={lang}
              title={t.logIn}
              client={client}
              onSession={async (session) => {
                const owned = await ownedVault(session.user.id);
                setEmail(
                  session.user.email || (session.user.phone ? `+${session.user.phone}` : ''),
                );
                setToken(session.access_token);
                setUserId(session.user.id);
                setVault(owned);
                setHeir(owned?.others[0]?.id ?? '');
                setStep('confirm');
              }}
            />
          ) : step === 'confirm' ? (
            <form onSubmit={(e) => void remove(e)} className="flex flex-col gap-5">
              <p className="text-body text-ink-600">{fill(t.signedInAs, { email })}</p>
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
              <div className="flex flex-wrap items-center gap-3 rounded-md bg-surface-2 p-4 text-body">
                <p className="min-w-0 flex-1 basis-56">{t.copyFirst}</p>
                <button
                  type="button"
                  disabled={copying === 'busy'}
                  onClick={() => void copy()}
                  className="min-h-11 rounded-pill border border-line bg-surface px-5 text-label font-semibold disabled:text-ink-600"
                >
                  {t.copy}
                </button>
                {copying === 'failed' ? (
                  <p role="alert" className="w-full text-expired-700">
                    {t.copyFailed}
                  </p>
                ) : null}
              </div>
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
              {failed ? (
                <p role="alert" className="text-body text-expired-700">
                  {t.failed}
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
                <a
                  href={href(lang, '')}
                  className="flex min-h-12 items-center justify-center rounded-pill border border-line px-6 text-label font-semibold"
                >
                  {t.cancel}
                </a>
                <button
                  type="submit"
                  disabled={!ready || busy}
                  className="min-h-12 rounded-pill bg-expired-50 px-6 text-label font-semibold text-expired-700 disabled:bg-line disabled:text-ink-600"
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
