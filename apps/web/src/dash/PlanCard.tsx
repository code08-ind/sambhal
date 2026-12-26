'use client';
// The plan (Designs/Manage plan, Paywall): what they have, buying Plus or Family, and stopping it
import {
  FREE_ITEM_LIMIT,
  formatDate,
  formatMoney,
  PLAN_PRICES,
  planDay,
  type ReceiptFacts,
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
import { Receipts } from './Receipts';
import type { Ui } from './parts';
import { Waiting } from './Waiting';
import {
  type Bought,
  buy,
  type Offer,
  type PaidPlan,
  type Period,
  type PlanStatus,
  planStatus,
  stopPlan,
} from './plan';

const PERIODS = ['year', 'month'] as const;

export function PlanCard({
  db,
  user,
  backedUp,
  className,
  onReceipt,
  ui: { t, lang },
}: {
  db: SupabaseClient;
  user: User;
  backedUp: number;
  className: string;
  onReceipt: (r: ReceiptFacts) => void;
  ui: Ui;
}) {
  const all = text[lang];
  const p = all.dash.pages;
  const w = all.dash.buy;
  const [now, setNow] = useState<PlanStatus | null>(null);
  const [unknown, setUnknown] = useState(false);
  // Null until they choose: nothing is bought or agreed to by leaving a box as it was
  const [plan, setPlan] = useState<PaidPlan | null>(null);
  const [period, setPeriod] = useState<Period | null>(null);
  const [once, setOnce] = useState<boolean | null>(null);
  // Somebody with a plan opens the choices first
  const [moving, setMoving] = useState(false);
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
  // After cancelling. What was bought ahead still comes.
  const end = now.next?.until ?? now.paid_until;
  const lastDay = end ? formatDate(planDay(end, false), lang) : '';
  const from = (at: string) => formatDate(planDay(at, true), lang);

  // What the choices below stand for: some moves aren't there for every plan and period
  const offers = now.offers ?? [];
  const periods = PERIODS.filter((x) => offers.some((o) => o.period === x));
  const only = periods.length === 1 ? periods[0] : undefined;
  const per = periods.find((x) => x === period) ?? only;
  const inPeriod = offers.filter((o) => o.period === per);
  const offer =
    inPeriod.find((o) => o.plan === plan) ?? (inPeriod.length === 1 ? inPeriod[0] : undefined);
  const payOnce = offer && !offer.auto ? true : once;
  const price = (k: PaidPlan, per: Period) =>
    t(per === 'year' ? 'plans.perYear' : 'plans.perMonth', {
      price: formatMoney(PLAN_PRICES[k][per]),
    });

  const big = (o: Offer) => (o.credit_paise ? formatMoney(o.pay_paise) : price(o.plan, o.period));
  const act = (o: Offer) =>
    payOnce
      ? fill(w.pay, { price: formatMoney(o.pay_paise) })
      : fill(o.starts ? w.agree : w.pay, { price: price(o.plan, o.period) });
  const small = (o: Offer) => {
    const values = {
      amount: formatMoney(o.pay_paise),
      date: o.starts ? from(o.starts) : '',
      length: w.lengths[o.period],
      every: w.every[o.period],
    };
    if (payOnce) return fill(o.starts ? w.smallOnceLater : w.smallOnce, values);
    return fill(o.starts ? w.smallLater : w.small, values);
  };

  async function pay(chosen: Offer) {
    if (payOnce === null) return;
    setBusy(true);
    setSaid(null);
    setNotice(false);
    setStep('opening');
    const about = `${t(`plans.${chosen.plan}`)}, ${payOnce ? w.lengths[chosen.period] : price(chosen.plan, chosen.period)}`;
    const { how, status } = await buy(db, user, chosen, payOnce, { name: all.name, about }, setStep)
      // Whatever goes wrong, the page must not stay covered
      .catch((): { how: Bought; status?: PlanStatus } => ({ how: 'failed' }));
    setStep(null);
    setBusy(false);
    if (status) setNow(status);
    if (how === 'closed') return;
    const ok = how === 'on' || how === 'later' || how === 'waiting';
    if (ok) setMoving(false);
    const values = {
      plan: t(`plans.${chosen.plan}`),
      date: chosen.starts ? from(chosen.starts) : '',
    };
    setSaid({ ok, title: fill(w.titles[how], values), words: fill(w.said[how], values) });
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
      {now.next ? (
        <p className="text-body text-ink-600">
          {t(now.next.renews ? 'plans.thenRenews' : 'plans.then', {
            plan: t(`plans.${now.next.plan}`),
            price: price(now.next.plan, now.next.period),
            date: from(now.next.starts),
          })}
        </p>
      ) : null}
      {now.payment_failed ? <p className="text-body text-expiring-700">{w.failedBefore}</p> : null}

      {offers.length > 0 && !free && !moving ? (
        <button
          type="button"
          onClick={() => {
            setSaid(null);
            setMoving(true);
          }}
          className={`${primary} self-start`}
        >
          {w.change}
        </button>
      ) : null}
      {offers.length > 0 && (free || moving) ? (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          {now.test ? (
            <p className="rounded-md bg-expiring-50 px-4 py-3 text-label text-expiring-700">
              {w.test}
            </p>
          ) : null}
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-label font-semibold">{w.howOften}</legend>
            {periods.map((x) => (
              <label key={x} className={choice(per === x)}>
                <input
                  type="radio"
                  name="period"
                  className="size-5 shrink-0 accent-brand-600"
                  checked={per === x}
                  onChange={() => setPeriod(x)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-body">
                    {t(x === 'year' ? 'plans.yearly' : 'plans.monthly')}
                  </span>
                  {per ? null : (
                    <span className="block text-label font-normal text-ink-600">
                      {offers
                        .filter((o) => o.period === x)
                        .map((o) => `${t(`plans.${o.plan}`)} ${price(o.plan, x)}`)
                        .join(' · ')}
                    </span>
                  )}
                </span>
                {x === 'year' ? (
                  <span className="text-label font-semibold text-covered-600">
                    {t('plans.save', {
                      percent: offer
                        ? yearlySaving(offer.plan)
                        : Math.min(yearlySaving('plus'), yearlySaving('family')),
                    })}
                  </span>
                ) : null}
              </label>
            ))}
          </fieldset>
          {per ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-2 text-label font-semibold">{w.which}</legend>
              {inPeriod.map((o) => (
                <label key={o.plan} className={choice(offer === o)}>
                  <input
                    type="radio"
                    name="plan"
                    className="size-5 shrink-0 accent-brand-600"
                    checked={offer === o}
                    onChange={() => setPlan(o.plan)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{t(`plans.${o.plan}`)}</span>
                    <span className="block text-label font-normal text-ink-600">
                      {t(`plans.${o.plan}Line`)}
                    </span>
                    {o.starts ? (
                      <span className="block text-label font-normal text-ink-600">
                        {fill(w.startsOn, { date: from(o.starts) })}
                      </span>
                    ) : null}
                    {o.credit_paise ? (
                      <span className="block text-label font-normal text-covered-600">
                        {fill(w.credit, {
                          price: price(o.plan, o.period),
                          off: formatMoney(o.credit_paise),
                        })}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-body font-semibold tabular-nums">{big(o)}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {offer?.auto ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-2 text-label font-semibold">{w.how}</legend>
              {[false, true].map((x) => (
                <label key={String(x)} className={choice(once === x)}>
                  <input
                    type="radio"
                    name="once"
                    className="size-5 shrink-0 accent-brand-600"
                    checked={once === x}
                    onChange={() => setOnce(x)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold">{x ? w.once : w.auto}</span>
                    <span className="block text-label font-normal text-ink-600">
                      {x ? w.onceBy : w.autoBy}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <button
            type="button"
            disabled={busy || !offer || payOnce === null}
            onClick={() => offer && void pay(offer)}
            className={primary}
          >
            {busy ? w.opening : !offer ? w.choosePlan : payOnce === null ? w.choose : act(offer)}
          </button>
          <p className="text-label font-normal text-ink-600">
            {!offer || payOnce === null ? null : `${small(offer)} `}
            {w.noGst}{' '}
            <Link href={href(lang, 'refunds')} className="underline underline-offset-4">
              {all.footer.refunds}
            </Link>
            {' · '}
            <Link href={href(lang, 'contact')} className="underline underline-offset-4">
              {w.seller}
            </Link>
          </p>
          {free ? null : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setMoving(false)}
              className={`${secondary} self-start`}
            >
              {w.notNow}
            </button>
          )}
        </div>
      ) : null}
      {now.renews || now.next?.renews ? (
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
      {now.has_receipts ? <Receipts db={db} onReceipt={onReceipt} ui={{ t, lang }} /> : null}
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
