// The receipt for a paid plan, as the same document as the claim kit (paper.ts). The seller isn't
// registered for GST, so it is a receipt, never a "tax invoice", and shows no tax.
import { formatDate, formatMoney } from './format';
import type { Language } from './i18n';
import type { Translate } from './items';
import { esc, type Paper, paperFacts, paperSection, paperTotals } from './paper';
import { planDay } from './plans';

export interface ReceiptFacts {
  /** Razorpay's number for the payment: the receipt's number too */
  payment_id: string;
  paid_at: string;
  plan: 'plus' | 'family';
  period: 'month' | 'year';
  amount_paise: number;
  /** Taken off the price for the time left on another plan */
  credit_paise: number;
  refunded_paise: number;
  /** The time it pays for: `until` is the midnight in India when it ends */
  from: string | null;
  until: string | null;
}
export interface Seller {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export function receiptPaper(
  r: ReceiptFacts,
  seller: Seller,
  customer: { name?: string | null; email?: string | null; phone?: string | null },
  language: Language,
  t: Translate,
): Paper {
  const day = (at: string, starts: boolean) => formatDate(planDay(at, starts), language);
  const paidOn = day(r.paid_at, true);
  const plan = `${t('app.name')} ${t(`plans.${r.plan}`)}`;
  return {
    title: t('receipt.title'),
    sub: `${plan} · ${t(`receipt.${r.period}`)}`,
    date: paidOn,
    reference: r.payment_id,
    body: [
      paperTotals([
        [t('receipt.paid'), formatMoney(r.amount_paise)],
        [t('receipt.paidOn'), paidOn],
        ...(r.refunded_paise
          ? [[t('receipt.refunded'), formatMoney(r.refunded_paise)] as const]
          : []),
      ]),
      paperSection(
        t('receipt.soldBy'),
        paperFacts([
          [t('receipt.name'), seller.name],
          [t('receipt.address'), seller.address],
          [t('receipt.phone'), seller.phone],
          [t('receipt.email'), seller.email],
        ]),
      ),
      paperSection(
        t('receipt.customer'),
        paperFacts([
          [t('receipt.name'), customer.name],
          [t('receipt.email'), customer.email],
          [t('receipt.phone'), customer.phone],
        ]),
      ),
      paperSection(
        t('receipt.details'),
        paperFacts([
          [t('receipt.number'), r.payment_id],
          [t('receipt.plan'), plan],
          [t('receipt.length'), t(`receipt.${r.period}`)],
          [t('receipt.from'), r.from ? day(r.from, true) : null],
          [t('receipt.until'), r.until ? day(r.until, false) : null],
          [
            t('receipt.price'),
            r.credit_paise ? formatMoney(r.amount_paise + r.credit_paise) : null,
          ],
          [t('receipt.credit'), r.credit_paise ? `− ${formatMoney(r.credit_paise)}` : null],
          [t('receipt.paid'), formatMoney(r.amount_paise)],
          [t('receipt.refunded'), r.refunded_paise ? formatMoney(r.refunded_paise) : null],
          [t('receipt.by'), 'Razorpay'],
        ]),
      ),
      `<div class="box" style="margin-top:16px">${esc(t('receipt.noGst'))}</div>`,
    ].join(''),
    end: t('receipt.noSign'),
  };
}
