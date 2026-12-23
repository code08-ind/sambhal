'use client';
// Family (Designs/Family, Family - Invite): who is in the vault, who gets reminders, and invites
// (FR-FAM-1 to 4). The server's functions decide; creating, roles and leaving are in the app.
import { formatDate, initials, localDay } from '@sambhal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Copy, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { primary, secondary } from '@/components/form';
import { site } from '@/site';
import { text } from '@/text';
import type { Data, Item, Role, Vault } from './data';
import type { Ui } from './parts';
import { Switch } from './Switch';

interface Waiting {
  id: string;
  role: Role;
  expires_at: string;
}
const MOST = 6;
const card = 'rounded-lg border border-line bg-surface p-5 shadow-1 sm:p-6 dark:shadow-none';

export function FamilyView({
  db,
  data,
  items,
  userId,
  refresh,
  ui,
}: {
  db: SupabaseClient;
  data: Data;
  items: readonly Item[];
  userId: string;
  refresh: () => Promise<void>;
  ui: Ui;
}) {
  const family = data.vaults.find((v) => v.kind === 'family');
  const p = text[ui.lang].dash.pages;
  if (!family) {
    return (
      <div className="m-auto flex max-w-[460px] flex-col items-center gap-4 p-8 text-center">
        <span className="rounded-md bg-brand-50 p-5 text-brand-700">
          <Users size={32} aria-hidden />
        </span>
        <h2 className="text-headline font-semibold">{p.noFamily}</h2>
        <p className="text-body text-ink-600">{p.noFamilyBody}</p>
      </div>
    );
  }
  return <InVault key={family.id} {...{ db, data, items, userId, refresh, ui, family }} />;
}

function InVault({
  db,
  data,
  items,
  userId,
  refresh,
  ui: { t, lang, today },
  family,
}: Parameters<typeof FamilyView>[0] & { family: Vault }) {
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

  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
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
  useEffect(() => void readWaiting(), [readWaiting]);

  /** The server's word for why not, in the app's words for it */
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
        {problem ? (
          <p role="alert" className="rounded-md bg-expired-50 p-4 text-body text-expired-700">
            {problem}
          </p>
        ) : null}
        <section className={card}>
          <h2 className="text-headline font-semibold [overflow-wrap:anywhere]">{family.name}</h2>
          <p className="pt-1 text-body text-ink-600">
            {t('family.counts', {
              count: members.length,
              items: t('family.sharedItems', { count: shared.length }),
            })}
          </p>
        </section>
        <section className={card}>
          <div className="flex items-baseline justify-between gap-3 pb-2">
            <h2 className="text-headline font-semibold">{t('family.members')}</h2>
            <p className="text-caption text-ink-600">{t('family.getsReminders')}</p>
          </div>
          <ul>
            {members.map((m) => {
              const who = data.people.get(m.user_id);
              return (
                <li
                  key={m.user_id}
                  className="flex items-center gap-3 border-t border-line py-3 first:border-t-0"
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
                      void ask('vault_member_update', {
                        v: family.id,
                        member: m.user_id,
                        reminders,
                      }).then((ok) => (ok ? refresh() : undefined))
                    }
                  />
                </li>
              );
            })}
          </ul>
        </section>
        <p className="text-label font-normal text-ink-600">{p.familyInApp}</p>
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
    </div>
  );
}
