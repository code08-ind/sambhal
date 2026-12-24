'use client';
// Family (Designs/Family, Family - Invite, Member, No vault, Leave vault): making a vault, who is in it,
// roles, who gets reminders, invites, and leaving (FR-FAM-1 to 4). The server's functions decide.
import { formatDate, initials, isRealName, localDay } from '@sambhal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Copy, LogOut, Pencil, UserPlus, Users } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Field, input, primary, secondary } from '@/components/form';
import { site } from '@/site';
import { text } from '@/text';
import type { Data, Item, Role, Vault } from './data';
import { Confirm } from './Confirm';
import type { Ui } from './parts';
import { Switch } from './Switch';
import { type PlanStatus, planStatus } from './plan';

interface Waiting {
  id: string;
  role: Role;
  expires_at: string;
}
const MOST = 6;
const card = 'rounded-lg border border-line bg-surface p-5 shadow-1 sm:p-6 dark:shadow-none';

interface Props {
  db: SupabaseClient;
  data: Data;
  items: readonly Item[];
  userId: string;
  refresh: () => Promise<void>;
  ui: Ui;
}

export function FamilyView(props: Props) {
  // Here, because the vault it is about may be new or gone
  const [said, setSaid] = useState<string | null>(null);
  const family = props.data.vaults.find((v) => v.kind === 'family');
  return (
    <>
      {said ? (
        <p
          role="status"
          className="mx-5 mt-5 rounded-md bg-covered-50 p-4 text-body text-covered-700"
        >
          {said}
        </p>
      ) : null}
      {family ? (
        <InVault key={family.id} {...props} family={family} say={setSaid} />
      ) : (
        <NoVault {...props} say={setSaid} />
      )}
    </>
  );
}

/** Asks the server's function. Its word for why not is given in the app's words for it. */
function useAsk(db: SupabaseClient, t: Ui['t']) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function ask<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
    setBusy(true);
    setProblem(null);
    const { data: got, error } = await db.rpc(fn, args);
    setBusy(false);
    if (!error) return (got ?? true) as T;
    const key = `family.error.${error.message}`;
    const known = error.code === 'P0001' && t(key) !== key;
    setProblem(t(known ? key : error.code ? 'family.error.failed' : 'family.error.offline'));
    return null;
  }
  return { busy, problem, setProblem, ask };
}

function NameForm({
  start,
  action,
  busy,
  problem,
  onSave,
  onCancel,
  t,
}: {
  start: string;
  action: string;
  busy: boolean;
  problem: string | null;
  onSave: (name: string) => void;
  onCancel?: () => void;
  t: Ui['t'];
}) {
  const [wrong, setWrong] = useState(false);
  const error = wrong ? t('family.error.bad_name') : (problem ?? undefined);
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get('vault-name') ?? '').trim();
        const ok = isRealName(name);
        setWrong(!ok);
        if (ok) onSave(name);
      }}
      className="flex w-full flex-col gap-4 text-left"
    >
      <Field id="vault-name" label={t('family.nameLabel')} error={error}>
        <input
          id="vault-name"
          name="vault-name"
          defaultValue={start}
          maxLength={60}
          aria-invalid={!!error}
          aria-describedby={error ? 'vault-name-error' : undefined}
          className={input}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={primary}>
          {action}
        </button>
        {onCancel ? (
          <button type="button" disabled={busy} onClick={onCancel} className={secondary}>
            {t('common.cancel')}
          </button>
        ) : null}
      </div>
    </form>
  );
}

function NoVault({
  db,
  data,
  refresh,
  ui: { t, lang },
  say,
}: Props & { say: (s: string) => void }) {
  const { busy, problem, ask } = useAsk(db, t);
  // Not known yet: the server decides
  const [now, setNow] = useState<PlanStatus | null>(null);
  useEffect(() => void planStatus(db).then(setNow), [db]);
  // The family's name, as the app suggests it
  const last = data.name?.trim().split(/\s+/).pop();
  return (
    <div className="m-auto flex w-full max-w-[500px] flex-col items-center gap-4 p-8 text-center">
      <span className="rounded-md bg-brand-50 p-5 text-brand-700">
        <Users size={32} aria-hidden />
      </span>
      <h2 className="text-headline font-semibold">{t('family.noVaultTitle')}</h2>
      <p className="text-body text-ink-600">{t('family.noVaultBody')}</p>
      {now && now.plan !== 'family' ? (
        <section className={`${card} mt-2 flex w-full flex-col gap-2 text-left`}>
          <h3 className="text-body-l font-semibold">{t('family.paid')}</h3>
          <p className="text-body text-ink-600">{t('family.paidBody')}</p>
          {now.available && now.plan === 'free' ? (
            <p className="text-body text-ink-600">{text[lang].dash.pages.familyPlan}</p>
          ) : null}
        </section>
      ) : (
        <section className={`${card} mt-2 flex w-full flex-col gap-4`}>
          <h3 className="text-left text-body-l font-semibold">{t('family.create')}</h3>
          <NameForm
            start={last && isRealName(last) ? t('family.nameDefault', { name: last }) : ''}
            action={t('family.createAction')}
            busy={busy}
            problem={problem}
            onSave={(name) =>
              void ask('vault_create', { name }).then((ok) => {
                if (!ok) return;
                say(t('family.created', { name }));
                return refresh();
              })
            }
            t={t}
          />
          <p className="text-left text-label font-normal text-ink-600">{t('family.createHint')}</p>
        </section>
      )}
      <p className="text-label font-normal text-ink-600">{text[lang].dash.pages.joinInApp}</p>
    </div>
  );
}

function InVault({
  db,
  data,
  items,
  userId,
  refresh,
  ui: { t, lang, today },
  family,
  say,
}: Props & { family: Vault; say: (s: string | null) => void }) {
  const p = text[lang].dash.pages;
  const members = data.members
    .filter((m) => m.vault_id === family.id)
    .sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'));
  const mine = members.find((m) => m.user_id === userId)?.role;
  const runs = mine === 'owner' || mine === 'admin';
  const name = (id: string) => data.people.get(id)?.name ?? '…';

  const shared = items.filter((i) => i.vault_id === family.id);
  const ending = shared.filter(
    (i) =>
      !i.inactive &&
      i.coverages.some((c) => c.ends_on >= today && c.ends_on.slice(0, 7) === today.slice(0, 7)),
  ).length;

  const { busy, problem, setProblem, ask } = useAsk(db, t);
  const [asking, setAsking] = useState<
    { what: 'remove' | 'owner'; id: string } | { what: 'leave' } | null
  >(null);
  const [renaming, setRenaming] = useState(false);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('member');
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const readWaiting = useCallback(async () => {
    if (!runs) return;
    const res = await db
      .from('vault_invites')
      .select('id, role, expires_at')
      .eq('vault_id', family.id)
      .order('created_at');
    if (!res.error) setWaiting(res.data as Waiting[]);
  }, [db, family.id, runs]);
  // Again with each change: an invite is gone once it was used
  useEffect(() => void readWaiting(), [readWaiting, data]);

  /** Asks, reads everything again, and says what happened */
  async function act(fn: string, args: Record<string, unknown>, done?: string) {
    say(null);
    if (!(await ask(fn, { v: family.id, ...args }))) return;
    setAsking(null);
    setRenaming(false);
    if (done) say(done);
    await refresh();
  }
  const open = (next: typeof asking) => {
    setProblem(null);
    setAsking(next);
  };
  const alone = members.length === 1;
  const mustHandOver = mine === 'owner' && !alone;
  async function invite() {
    const made = await ask<{ code: string }>('vault_invite', { v: family.id, as_role: role });
    if (!made) return;
    setLink(`${site.url}/j/${made.code}`);
    setCopied(false);
    await readWaiting();
  }
  const words = link ? t('family.shareTextLink', { vault: family.name, link }) : '';

  return (
    <div className="grid items-start gap-5 p-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        {problem && !asking && !renaming ? (
          <p role="alert" className="rounded-md bg-expired-50 p-4 text-body text-expired-700">
            {problem}
          </p>
        ) : null}
        <section className={card}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-headline font-semibold [overflow-wrap:anywhere]">{family.name}</h2>
            {runs && !renaming ? (
              <button
                type="button"
                onClick={() => {
                  setProblem(null);
                  setRenaming(true);
                }}
                className="flex min-h-11 shrink-0 items-center gap-2 text-label font-semibold text-brand-700"
              >
                <Pencil size={18} aria-hidden />
                {t('family.rename')}
              </button>
            ) : null}
          </div>
          <p className="pt-1 text-body text-ink-600">
            {t('family.counts', {
              count: members.length,
              items: t('family.sharedItems', { count: shared.length }),
            })}
          </p>
          {renaming ? (
            <div className="pt-4">
              <NameForm
                start={family.name}
                action={t('common.save')}
                busy={busy}
                problem={problem}
                onSave={(name) => void act('vault_rename', { name }, t('family.renamed'))}
                onCancel={() => {
                  setProblem(null);
                  setRenaming(false);
                }}
                t={t}
              />
            </div>
          ) : null}
        </section>
        <section className={card}>
          <div className="flex items-baseline justify-between gap-3 pb-2">
            <h2 className="text-headline font-semibold">{t('family.members')}</h2>
            <p className="text-caption text-ink-600">{t('family.getsReminders')}</p>
          </div>
          <ul>
            {members.map((m) => {
              const who = data.people.get(m.user_id);
              const manage = runs && m.user_id !== userId && m.role !== 'owner';
              return (
                <li
                  key={m.user_id}
                  className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0"
                >
                  <span
                    aria-hidden
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-brand-50 text-label font-semibold text-brand-700"
                  >
                    {initials(name(m.user_id))}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-semibold [overflow-wrap:anywhere]">
                      {name(m.user_id)}
                    </p>
                    <p className="text-label font-normal text-ink-600">
                      {[
                        m.user_id === userId ? t('family.you') : null,
                        t(`family.role.${m.role}`),
                        who?.simple ? t('family.simpleMode') : null,
                        m.managed_by && data.people.has(m.managed_by)
                          ? t('family.helpedBy', { name: name(m.managed_by) })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <Switch
                    label={t('family.remindersFor', { name: name(m.user_id) })}
                    on={m.gets_reminders}
                    // Their own, or anybody's for who runs the vault; the owner's is the owner's
                    disabled={busy || !(m.user_id === userId || (runs && m.role !== 'owner'))}
                    onChange={(reminders) =>
                      void act('vault_member_update', { member: m.user_id, reminders })
                    }
                  />
                  {manage ? (
                    <div className="flex w-full min-w-0 items-center gap-4 sm:pl-14">
                      <select
                        aria-label={`${t('family.roleLabel')}: ${name(m.user_id)}`}
                        value={m.role}
                        disabled={busy}
                        onChange={(e) => {
                          const next = e.target.value as Role;
                          if (next === 'owner') open({ what: 'owner', id: m.user_id });
                          else
                            void act('vault_member_update', { member: m.user_id, new_role: next });
                        }}
                        className="min-h-11 w-0 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-3 text-label text-ink-900"
                      >
                        {(['owner', 'admin', 'member', 'viewer'] as const)
                          // Only the owner can hand the vault over
                          .filter((r) => r !== 'owner' || mine === 'owner')
                          .map((r) => (
                            <option key={r} value={r}>
                              {`${t(`family.role.${r}`)}: ${t(`family.roleAbout.${r}`)}`}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${t('family.remove')}: ${name(m.user_id)}`}
                        onClick={() => open({ what: 'remove', id: m.user_id })}
                        className="min-h-11 text-label font-semibold text-expired-700 underline"
                      >
                        {t('family.removeAction')}
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
        <button
          type="button"
          disabled={busy}
          onClick={() => open({ what: 'leave' })}
          className="flex min-h-12 items-center justify-center gap-2 self-start rounded-pill bg-expired-50 px-6 text-label font-semibold text-expired-700"
        >
          <LogOut size={18} aria-hidden />
          {t('family.leave')}
        </button>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <div className="grid grid-cols-2 gap-5">
          {(
            [
              [t('family.shared'), shared.length],
              [t('family.expiringMonth'), ending],
            ] as const
          ).map(([label, n]) => (
            <section key={label} className={card}>
              <h2 className="text-label font-normal text-ink-600">{label}</h2>
              <p className="pt-1 text-[32px] font-semibold leading-tight tabular-nums">{n}</p>
            </section>
          ))}
        </div>
        {runs ? (
          <section className={`${card} flex flex-col gap-4`}>
            <h2 className="text-headline font-semibold">{t('family.invite')}</h2>
            {members.length >= MOST ? (
              <p className="text-body text-ink-600">{t('family.error.vault_full')}</p>
            ) : (
              <>
                <fieldset className="flex flex-col gap-2">
                  <legend className="pb-2 text-label font-semibold">{t('family.roleLabel')}</legend>
                  {(['member', 'admin', 'viewer'] as const).map((r) => (
                    <label
                      key={r}
                      className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-md border px-4 py-2 ${role === r ? 'border-brand-600 bg-brand-50' : 'border-line-strong'}`}
                    >
                      <input
                        type="radio"
                        name="role"
                        checked={role === r}
                        onChange={() => {
                          setRole(r);
                          setLink(null); // the link shown was for another role
                        }}
                        className="h-5 w-5 shrink-0 accent-brand-600"
                      />
                      <span className="flex flex-col">
                        <span className="text-body font-semibold">{t(`family.role.${r}`)}</span>
                        <span className="text-label font-normal text-ink-600">
                          {t(`family.roleHint.${r}`)}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                {link ? (
                  <div role="status" className="flex flex-col gap-3 rounded-md bg-surface-2 p-4">
                    <p className="text-label font-semibold">{p.inviteLink}</p>
                    <p className="break-all text-body">{link}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(link).then(
                            () => setCopied(true),
                            () => undefined, // the link is on the screen to select
                          )
                        }
                        className={secondary}
                      >
                        <Copy size={18} aria-hidden />
                        {copied ? t('family.copied') : p.copyLink}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(words)}`}
                        target="_blank"
                        rel="noreferrer"
                        className={secondary}
                      >
                        {t('family.shareWhatsApp')}
                      </a>
                    </div>
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void invite()}
                  className={`${link ? secondary : primary} flex items-center justify-center gap-2`}
                >
                  <UserPlus size={18} aria-hidden />
                  {t(link ? 'family.newInvite' : 'family.invite')}
                </button>
                <p className="text-label font-normal text-ink-600">
                  {t('family.inviteFoot', { used: members.length })}
                </p>
              </>
            )}
          </section>
        ) : null}
        {waiting.length ? (
          <section className={card}>
            <h2 className="pb-2 text-headline font-semibold">{p.waiting}</h2>
            <ul>
              {waiting.map((w) => (
                <li
                  key={w.id}
                  className="flex flex-wrap items-center gap-3 border-t border-line py-2 first:border-t-0"
                >
                  <span className="flex-1 text-body">
                    {t('family.inviteEnds', {
                      role: t(`family.role.${w.role}`),
                      date: formatDate(localDay(w.expires_at), lang),
                    })}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void ask('vault_invite_cancel', { invite: w.id }).then((ok) => {
                        if (!ok) return;
                        setLink(null); // it may be the one that was cancelled
                        return readWaiting();
                      })
                    }
                    className="min-h-11 text-label font-semibold text-expired-700 underline"
                  >
                    {t('family.cancelInvite')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
      {asking ? (
        <Confirm
          key={asking.what}
          {...question(asking)}
          no={t(asking.what === 'leave' && mustHandOver ? 'common.close' : 'common.cancel')}
          busy={busy}
          problem={problem}
          onClose={() => open(null)}
        />
      ) : null}
    </div>
  );

  function question(q: NonNullable<typeof asking>) {
    if (q.what === 'remove')
      return {
        title: t('family.removeTitle', { name: name(q.id) }),
        body: t('family.removeBody'),
        yes: t('family.removeAction'),
        danger: true,
        onYes: () =>
          void act(
            'vault_member_remove',
            { member: q.id },
            t('family.removed', { name: name(q.id) }),
          ),
      };
    if (q.what === 'owner')
      return {
        title: t('family.ownerTitle', { name: name(q.id) }),
        body: t('family.ownerBody', { vault: family.name }),
        yes: t('family.ownerAction'),
        onYes: () => void act('vault_member_update', { member: q.id, new_role: 'owner' }),
      };
    if (mustHandOver)
      return { title: t('family.leaveOwnerTitle'), body: p.leaveOwner, onYes: () => undefined };
    return {
      title: t(alone ? 'family.leaveAloneTitle' : 'family.leaveTitle', { name: family.name }),
      body: alone ? t('family.leaveAloneBody') : t('family.leaveBody', { count: shared.length }),
      yes: t(alone ? 'family.leaveAloneAction' : 'family.leaveAction'),
      danger: true,
      onYes: () => void act('vault_leave', {}, t('family.left', { name: family.name })),
    };
  }
}
