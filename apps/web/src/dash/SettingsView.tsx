'use client';
// Settings (Designs/Settings), what makes sense away from the phone: the name, the plan, consents,
// a copy of the data, help and deleting the account (FR-SET-1 to 6, FR-SHR-1).
import {
  type ConsentPurpose,
  consentPurposes,
  FREE_ITEM_LIMIT,
  NOTICE_VERSION,
} from '@sambhal/shared';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { ChevronRight, Download } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useState } from 'react';
import { Field, input, primary, secondary } from '@/components/form';
import { href, type PageName } from '@/site';
import { text } from '@/text';
import { type Data, type Item, push } from './data';
import { exportCsv } from './exportCsv';
import type { Ui } from './parts';
import { Switch } from './Switch';

const card =
  'flex flex-col gap-4 rounded-lg border border-line bg-surface p-5 shadow-1 sm:p-6 dark:shadow-none';

export function SettingsView({
  db,
  user,
  data,
  items,
  refresh,
  ui: { t, lang, today },
}: {
  db: SupabaseClient;
  user: User;
  data: Data;
  items: readonly Item[];
  refresh: () => Promise<void>;
  ui: Ui;
}) {
  const all = text[lang];
  const p = all.dash.pages;
  const [said, setSaid] = useState<{ ok: boolean; at: 'name' | 'consent'; words: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  async function saveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (!name) return setSaid({ ok: false, at: 'name', words: t('settings.nameError') });
    setBusy(true);
    const problem = await push(db, [
      { table: 'profiles', row: { id: user.id, display_name: name } },
    ]);
    if (!problem) await refresh();
    setBusy(false);
    setSaid(
      problem
        ? { ok: false, at: 'name', words: t('family.error.failed') }
        : { ok: true, at: 'name', words: t('settings.nameSaved') },
    );
  }

  // Null until they are read: a switch must not show a guess
  const [consents, setConsents] = useState<Partial<Record<ConsentPurpose, boolean>> | null>(null);
  const [plan, setPlan] = useState<'free' | 'plus' | 'family' | null>(null);
  useEffect(() => {
    void (async () => {
      const [rows, ent] = await Promise.all([
        db
          .from('consents')
          .select('purpose, granted, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        db.from('entitlements').select('plan, expires_at').eq('user_id', user.id).maybeSingle(),
      ]);
      if (!rows.error) {
        const latest: Partial<Record<ConsentPurpose, boolean>> = {};
        for (const r of rows.data as { purpose: ConsentPurpose; granted: boolean }[])
          latest[r.purpose] ??= r.granted;
        setConsents(latest);
      }
      if (!ent.error) {
        const e = ent.data as {
          plan: 'free' | 'plus' | 'family';
          expires_at: string | null;
        } | null;
        const live = e && (!e.expires_at || Date.parse(e.expires_at) > Date.now());
        setPlan(live ? e.plan : 'free');
      }
    })();
  }, [db, user.id]);
  async function choose(purpose: ConsentPurpose, granted: boolean) {
    setBusy(true);
    // A new row each time: the history is kept
    const { error } = await db
      .from('consents')
      .insert({ user_id: user.id, purpose, granted, notice_version: NOTICE_VERSION });
    setBusy(false);
    if (error) return setSaid({ ok: false, at: 'consent', words: t('privacy.offline') });
    setSaid(null);
    setConsents((c) => ({ ...c, [purpose]: granted }));
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob([exportCsv(items, data.renewals)], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t('exportData.fileName')} ${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const note = (at: 'name' | 'consent') =>
    said?.at === at ? (
      <p
        role={said.ok ? 'status' : 'alert'}
        className={`text-label ${said.ok ? 'text-covered-600' : 'text-expired-700'}`}
      >
        {said.words}
      </p>
    ) : null;
  const used = Math.min(data.backedUp, FREE_ITEM_LIMIT);
  const links: [PageName, string][] = [
    ['support', p.help],
    ['feedback', all.feedback.title],
    ['privacy', p.privacyPolicy],
    ['terms', p.terms],
  ];

  return (
    <div className="grid items-start gap-5 p-5 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
        <section className={card}>
          <h2 className="text-headline font-semibold">{p.account}</h2>
          <form onSubmit={(e) => void saveName(e)} noValidate className="flex flex-col gap-3">
            <Field id="name" label={t('settings.yourName')}>
              <input
                id="name"
                name="name"
                key={data.name}
                defaultValue={data.name}
                maxLength={80}
                autoComplete="name"
                aria-describedby="name-hint"
                aria-invalid={said?.at === 'name' && !said.ok}
                className={input}
              />
            </Field>
            <p id="name-hint" className="text-label font-normal text-ink-600">
              {t('settings.nameHint')}
            </p>
            {note('name')}
            <button type="submit" disabled={busy} className={`${primary} self-start`}>
              {p.save}
            </button>
          </form>
          <p className="border-t border-line pt-4 text-body text-ink-600 [overflow-wrap:anywhere]">
            {[user.email, user.phone ? `+${user.phone}` : null].filter(Boolean).join(' · ')}
          </p>
        </section>
        {plan ? (
          <section className={card}>
            <h2 className="text-headline font-semibold">{p.plan}</h2>
            <p className="text-[24px] font-semibold leading-tight">
              {t(plan === 'free' ? 'plans.freePrice' : `plans.${plan}`)}
            </p>
            {plan === 'free' ? (
              <div className="flex flex-col gap-2">
                <p className="flex justify-between gap-3 text-body">
                  {t('plans.items')}
                  <span className="tabular-nums text-ink-600">
                    {t('plans.ofItems', { used, limit: FREE_ITEM_LIMIT })}
                  </span>
                </p>
                <div aria-hidden className="h-2 overflow-hidden rounded-pill bg-surface-2">
                  <div
                    className="h-2 rounded-pill bg-brand-600"
                    style={{ width: `${(used / FREE_ITEM_LIMIT) * 100}%` }}
                  />
                </div>
              </div>
            ) : null}
            <p className="text-label font-normal text-ink-600">{p.planNote}</p>
          </section>
        ) : null}
        <section className={card}>
          <h2 className="text-headline font-semibold">{t('exportData.title')}</h2>
          <p className="text-body text-ink-600">{p.exportHint}</p>
          <button type="button" onClick={download} className={`${secondary} self-start`}>
            <Download size={18} aria-hidden />
            {p.exportButton}
          </button>
          <p className="text-label font-normal text-ink-600">{p.exportInApp}</p>
        </section>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <section className={card}>
          <h2 className="text-headline font-semibold">{t('privacy.title')}</h2>
          <p className="text-body text-ink-600">{t('privacy.intro')}</p>
          {note('consent')}
          {consentPurposes.map((c) => (
            <div key={c} className="flex items-center gap-4 border-t border-line pt-4">
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold">{t(`privacy.${c}`)}</p>
                <p className="text-label font-normal text-ink-600">{t(`privacy.${c}Hint`)}</p>
              </div>
              <Switch
                label={t(`privacy.${c}`)}
                on={consents?.[c] === true}
                disabled={busy || !consents}
                onChange={(on) => void choose(c, on)}
              />
            </div>
          ))}
        </section>
        <nav
          aria-label={p.help}
          className="rounded-lg border border-line bg-surface px-5 shadow-1 dark:shadow-none"
        >
          {links.map(([to, label]) => (
            <Link
              key={to}
              href={href(lang, to)}
              className="flex min-h-14 items-center justify-between gap-3 border-t border-line text-body font-semibold first:border-t-0"
            >
              {label}
              <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-600" />
            </Link>
          ))}
        </nav>
        <p className="text-label font-normal text-ink-600">{p.appOnly}</p>
        <Link
          href={href(lang, 'delete-account')}
          className="flex min-h-14 flex-col justify-center rounded-lg bg-expired-50 px-5 py-4 text-expired-700"
        >
          <span className="text-body font-semibold">{t('privacy.delete')}</span>
          <span className="text-label font-normal">{t('privacy.deleteHint')}</span>
        </Link>
      </div>
    </div>
  );
}
