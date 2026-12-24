'use client';
// The plan (Designs/Manage plan, Paywall): what they have, buying Plus or Family, and stopping it
import {
  FREE_ITEM_LIMIT,
  formatDate,
  formatMoney,
  PLAN_PRICES,
  planDay,
  yearlySaving,
} from '@sambhal/shared';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { primary, secondary } from '@/components/form';
import { href } from '@/site';
import { fill, text } from '@/text';
import { CONCERN } from '@/components/Feedback';
import { Confirm } from './Confirm';
import { Notice } from './Notice';
import type { Ui } from './parts';
import { Waiting } from './Waiting';
import {
  type Bought,
  buy,
  type PaidPlan,
  type Period,
  type PlanStatus,
  planStatus,
  stopPlan,
} from './plan';

const PLANS = ['plus', 'family'] as const;
const PERIODS = ['year', 'month'] as const;

export function PlanCard({
  db,
  user,
  backedUp,
  className,
  ui: { t, lang },
}: {
  db: SupabaseClient;
  user: User;
  backedUp: number;
  className: string;
  ui: Ui;
}) {
  const all = text[lang];
  const p = all.dash.pages;
  const w = all.dash.buy;
  const [now, setNow] = useState<PlanStatus | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [plan, setPlan] = useState<PaidPlan>('plus');
  const [period, setPeriod] = useState<Period>('year');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  // 'opening' and 'checking' cover the page; not while Razorpay's own window is open
  const [step, setStep] = useState<'opening' | 'paying' | 'checking' | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; title?: string; words: string } | null>(null);
  const [notice, setNotice] = useState(false);
  const closeNotice = useCallback(() => setNotice(false), []);
  useEffect(() => {
    void planStatus(db).then((s) => (s ? setNow(s) : setUnknown(true)));
  }, [db, user.id]);
  if (unknown) {
    return (
      <section className={className}>
        <h2 className="text-headline font-semibold">{p.plan}</h2>
        <p className="text-body text-ink-600">{w.unknown}</p>
      </section>
    );
  }
  if (!now) return null;

  const free = now.plan === 'free';
  const used = Math.min(backedUp, FREE_ITEM_LIMIT);
  const until = now.paid_until ? formatDate(planDay(now.paid_until, now.renews), lang) : null;
  // After cancelling
  const lastDay = now.paid_until ? formatDate(planDay(now.paid_until, false), lang) : '';
  const price = (k: PaidPlan, per: Period) =>
    t(per === 'year' ? 'plans.perYear' : 'plans.perMonth', {
      price: formatMoney(PLAN_PRICES[k][per]),
    });

  async function pay() {
    setBusy(true);
    setSaid(null);
    setNotice(false);
    setStep('opening');
    const about = `${t(`plans.${plan}`)}, ${price(plan, period)}`;
    const { how, status } = await buy(db, user, plan, period, { name: all.name, about }, setStep)
      // Whatever goes wrong, the page must not stay covered
      .catch((): { how: Bought; status?: PlanStatus } => ({ how: 'failed' }));
    setStep(null);
    setBusy(false);
    if (status) setNow(status);
    if (how === 'closed') return;
    const ok = how === 'on' || how === 'waiting';
    const title = fill(w.titles[how], { plan: t(`plans.${plan}`) });
    setSaid({ ok, title, words: w.said[how] });
    setNotice(true);
  }
  async function stop() {
    setBusy(true);
    setSaid(null);
    const status = await stopPlan(db);
    setBusy(false);
    if (!status) return setSaid({ ok: false, words: w.stopFailed });
    setNow(status);
    setAsking(false);
    setSaid({ ok: true, title: w.stoppedTitle, words: w.stopped });
    setNotice(true);
  }

  // The feedback form, which reaches the team by email, filled in for this
  const concern = (
    <Link
      href={`${href(lang, 'feedback')}?about=payment`}
      onClick={() => sessionStorage.setItem(CONCERN, user.email ?? '')}
      className="inline-block py-1 font-semibold underline underline-offset-4"
    >
      {w.concern}
    </Link>
  );
  const choice = (on: boolean) =>
    `flex min-h-12 cursor-pointer items-center gap-3 rounded-md border-2 px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600 ${on ? 'border-brand-600 bg-brand-50' : 'border-line'}`;

  return (
    <section className={className} aria-labelledby="plan-title">
      <h2 id="plan-title" className="text-headline font-semibold">
        {p.plan}
      </h2>
      <p className="text-[24px] font-semibold leading-tight">
        {t(free ? 'plans.freePrice' : `plans.${now.plan}`)}
      </p>
      {free ? (
        <div className="flex flex-col gap-2">
          <p className="flex justify-between gap-3 text-body">
            <span className="text-ink-600">{t('plans.items')}</span>
            <span className="tabular-nums">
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
      ) : (
        <p className="text-body text-ink-600">
          {now.from_family
            ? t('plans.fromFamily')
            : until
              ? t(now.renews ? 'plans.renewsOn' : 'plans.endsOn', { date: until })
              : t('plans.freeForever')}
        </p>
      )}
      {now.payment_failed ? <p className="text-body text-expiring-700">{w.failedBefore}</p> : null}

      {now.available && free ? (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          {now.test ? (
            <p className="rounded-md bg-expiring-50 px-4 py-3 text-label text-expiring-700">
              {w.test}
            </p>
          ) : null}
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-label font-semibold">{w.howOften}</legend>
            {PERIODS.map((x) => (
              <label key={x} className={choice(period === x)}>
                <input
                  type="radio"
                  name="period"
                  className="size-5 shrink-0 accent-brand-600"
                  checked={period === x}
                  onChange={() => setPeriod(x)}
                />
                <span className="flex-1 text-body">
                  {t(x === 'year' ? 'plans.yearly' : 'plans.monthly')}
                </span>
                {x === 'year' ? (
                  <span className="text-label font-semibold text-covered-600">
                    {t('plans.save', { percent: yearlySaving(plan) })}
                  </span>
                ) : null}
              </label>
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-label font-semibold">{w.which}</legend>
            {PLANS.map((x) => (
              <label key={x} className={choice(plan === x)}>
                <input
                  type="radio"
                  name="plan"
                  className="size-5 shrink-0 accent-brand-600"
                  checked={plan === x}
                  onChange={() => setPlan(x)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold">{t(`plans.${x}`)}</span>
                  <span className="block text-label font-normal text-ink-600">
                    {t(`plans.${x}Line`)}
                  </span>
                </span>
                <span className="text-body font-semibold tabular-nums">{price(x, period)}</span>
              </label>
            ))}
          </fieldset>
          <button type="button" disabled={busy} onClick={() => void pay()} className={primary}>
            {busy ? w.opening : fill(w.pay, { price: price(plan, period) })}
          </button>
          <p className="text-label font-normal text-ink-600">
            {fill(w.small, { price: price(plan, period) })}{' '}
            <Link href={href(lang, 'refunds')} className="underline underline-offset-4">
              {all.footer.refunds}
            </Link>
          </p>
        </div>
      ) : null}
      {now.renews ? (
        <button
          type="button"
          onClick={() => {
            setSaid(null);
            setAsking(true);
          }}
          className={`${secondary} self-start`}
        >
          {w.stop}
        </button>
      ) : null}
      {said && !asking ? (
        <p
          role={said.ok ? 'status' : 'alert'}
          className={`text-label ${said.ok ? 'text-covered-600' : 'text-expired-700'}`}
        >
          {said.words}
          {said.ok ? null : <> {concern}</>}
        </p>
      ) : null}
      {step === 'opening' || step === 'checking' ? (
        <Waiting key={step} label={step === 'opening' ? w.opening : w.checking} />
      ) : null}
      {said?.title && notice ? (
        <Notice ok={said.ok} title={said.title} close={all.dash.close} onClose={closeNotice}>
          <p className="text-label font-normal text-ink-600">{said.words}</p>
          {said.ok ? null : <p className="text-label">{concern}</p>}
        </Notice>
      ) : null}
      {asking ? (
        <Confirm
          title={w.stopTitle}
          body={fill(w.stopBody, { date: lastDay })}
          yes={w.stop}
          no={w.keep}
          danger
          busy={busy}
          problem={said && !said.ok ? said.words : null}
          onYes={() => void stop()}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </section>
  );
}
