'use client';
// What Sambhal earns (admin_sales). Real payments only, and nobody's name: Razorpay has those.
import { formatMoney, groupIndian } from '@sambhal/shared';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { fill } from '@/text';
import { aiDollars, dayOf, type Period } from './numbers';
import {
  card,
  Chip,
  Heading,
  light,
  PeriodPills,
  td,
  th,
  Tile,
  useAsk,
  usePanel,
  Waiting,
} from './parts';

type Plan = 'plus' | 'family';
type Every = 'month' | 'year';
interface Answer {
  customers: number;
  monthly_paise: number;
  bought: number;
  bought_paise: number;
  refunded: number;
  ending: number;
  plans: { plan: Plan; period: Every; count: number }[];
  latest: {
    at: string;
    plan: Plan;
    period: Every;
    paise: number;
    renews: boolean;
    status: 'active' | 'ending' | 'ended' | 'refunded';
  }[];
  ai: { calls: number; failed: number; tokens_in: number; tokens_out: number };
}

export function Sales() {
  const { t, lang } = usePanel();
  const s = t.sales;
  const [period, setPeriod] = useState<Period>('30d');
  const { data, failed, reload } = useAsk<Answer>('admin_sales', { period });
  const states = {
    active: ['green', s.active],
    ending: ['amber', s.endingState],
    ended: ['grey', s.ended],
    refunded: ['red', s.refundedState],
  } as const;
  return (
    <>
      <Heading title={t.views.sales} about={s.about}>
        <PeriodPills value={period} onChange={setPeriod} />
      </Heading>
      {!data || failed ? <Waiting failed={failed} reload={reload} /> : null}
      {data ? (
        <>
          <section className="grid grid-cols-2 gap-4 xl:grid-cols-3">
            <Tile label={s.customers} value={groupIndian(data.customers)} note={s.customersAbout} />
            <Tile label={s.monthly} value={formatMoney(data.monthly_paise)} note={s.monthlyAbout} />
            <Tile
              label={s.bought}
              value={groupIndian(data.bought)}
              note={fill(s.boughtAbout, { amount: formatMoney(data.bought_paise) })}
            />
            <Tile label={s.refunded} value={groupIndian(data.refunded)} />
            <Tile label={s.ending} value={groupIndian(data.ending)} note={s.customersAbout} />
            <Tile
              label={s.ai}
              value={groupIndian(data.ai.calls)}
              note={fill(s.aiCost, {
                cost: aiDollars(data.ai).toFixed(2),
                count: groupIndian(data.ai.failed),
              })}
            />
          </section>
          {data.plans.length ? (
            <section className={`${card} flex flex-col gap-3`}>
              <h2 className="text-body-l font-semibold">{s.plans}</h2>
              <ul className="flex flex-col gap-2">
                {data.plans.map((p) => (
                  <li key={p.plan + p.period} className="flex justify-between gap-3 text-body">
                    <span>{`${s[p.plan]}, ${s[p.period]}`}</span>
                    <span className="tabular-nums text-ink-600">{groupIndian(p.count)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className={`${card} flex flex-col gap-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-body-l font-semibold">{s.latest}</h2>
                <p className="text-label font-normal text-ink-600">{s.latestAbout}</p>
              </div>
              <a
                href="https://dashboard.razorpay.com"
                target="_blank"
                rel="noreferrer"
                className={light}
              >
                {s.open}
                <ExternalLink size={16} aria-hidden />
              </a>
            </div>
            {data.latest.length ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      {[s.when, s.plan, s.paid, s.state].map((h) => (
                        <th key={h} scope="col" className={th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.latest.map((x, i) => (
                      <tr key={`${x.at}-${i}`} className="border-t border-line">
                        <td className={`${td} whitespace-nowrap`}>{dayOf(x.at, lang)}</td>
                        <td className={td}>
                          {`${s[x.plan]}, ${s[x.period]}${x.renews ? '' : `, ${s.once}`}`}
                        </td>
                        <td className={`${td} tabular-nums`}>{formatMoney(x.paise)}</td>
                        <td className={td}>
                          <Chip tone={states[x.status][0]}>{states[x.status][1]}</Chip>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-body text-ink-600">{s.none}</p>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}
