'use client';
// What was paid for plans, and the receipt for each payment. The browser makes the PDF, as it does for the
// claim kit, and the document is the same one (packages/shared/src/paper.ts).
import {
  formatDate,
  formatMoney,
  paperInside,
  planDay,
  type ReceiptFacts,
  receiptPaper,
} from '@sambhal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ArrowLeft, Printer } from 'lucide-react';
import { useState } from 'react';
import { secondary } from '@/components/form';
import { site } from '@/site';
import { fill, text } from '@/text';
import type { Ui } from './parts';
import { paidBefore } from './plan';

export function Receipts({
  db,
  onReceipt,
  ui: { t, lang },
}: {
  db: SupabaseClient;
  onReceipt: (r: ReceiptFacts) => void;
  ui: Pick<Ui, 't' | 'lang'>;
}) {
  const w = text[lang].dash.buy;
  const [list, setList] = useState<ReceiptFacts[] | 'loading' | 'failed' | null>(null);
  if (!Array.isArray(list)) {
    return (
      <>
        <button
          type="button"
          disabled={list === 'loading'}
          onClick={() => {
            setList('loading');
            void paidBefore(db).then((r) => setList(r ?? 'failed'));
          }}
          className={`${secondary} self-start`}
        >
          {list === 'loading' ? w.receiptsLoading : w.receipts}
        </button>
        {list === 'failed' ? (
          <p role="alert" className="text-label text-expired-700">
            {w.receiptsFailed}
          </p>
        ) : null}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 className="text-label font-semibold">{w.receipts}</h3>
      {list.length ? null : <p className="text-body text-ink-600">{w.receiptsNone}</p>}
      <ul className="flex flex-col divide-y divide-line">
        {list.map((r) => {
          const date = formatDate(planDay(r.paid_at, true), lang);
          const price = formatMoney(r.amount_paise);
          return (
            <li key={r.payment_id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block text-body font-semibold tabular-nums">{price}</span>
                <span className="block text-label font-normal text-ink-600">
                  {`${t(`plans.${r.plan}`)} · ${date}`}
                </span>
                {r.refunded_paise ? (
                  <span className="block text-label font-normal text-ink-600">
                    {fill(w.refunded, { price: formatMoney(r.refunded_paise) })}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                aria-label={fill(w.receiptOf, { date, price })}
                onClick={() => onReceipt(r)}
                className={secondary}
              >
                {w.receipt}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ReceiptView({
  receipt,
  customer,
  onBack,
  ui: { t, lang },
}: {
  receipt: ReceiptFacts;
  customer: { name: string | null; email: string | null; phone: string | null };
  onBack: () => void;
  ui: Pick<Ui, 't' | 'lang'>;
}) {
  const w = text[lang].dash.buy;
  const { business, ...person } = site.seller;
  const seller = { ...person, name: `${business} (${person.name})`, email: site.contact };
  const paper = receiptPaper(receipt, seller, customer, lang, t);
  function print() {
    // Browsers name the PDF after the page's title
    const title = document.title;
    document.title = `${paper.title} - ${receipt.payment_id}`;
    window.addEventListener('afterprint', () => (document.title = title), { once: true });
    window.print();
  }
  return (
    <div className="flex flex-col gap-5 p-5 print:p-0">
      <div className="flex flex-wrap gap-3 print:hidden">
        <button type="button" onClick={onBack} className={`${secondary} flex items-center gap-2`}>
          <ArrowLeft size={18} aria-hidden />
          {w.back}
        </button>
        <button
          type="button"
          onClick={print}
          className="flex min-h-12 items-center gap-2 rounded-pill bg-primary px-6 text-label font-semibold text-on-primary"
        >
          <Printer size={18} aria-hidden />
          {w.savePdf}
        </button>
      </div>
      <article className="w-full max-w-[794px] rounded-lg border border-line bg-white print:max-w-none print:border-0">
        {/* Everything in it is escaped by receiptPaper */}
        <div
          className="overflow-x-auto [overflow-wrap:anywhere]"
          dangerouslySetInnerHTML={{ __html: paperInside(paper, t) }}
        />
      </article>
    </div>
  );
}
