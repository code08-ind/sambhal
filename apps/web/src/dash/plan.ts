// Buying and stopping a plan (03_API_DESIGN.md section 10.1). The server decides everything; Razorpay's own
// window takes the payment, so card and UPI details never touch this page.
import type { ReceiptFacts } from '@sambhal/shared';
import type { SupabaseClient, User } from '@supabase/supabase-js';

export type PaidPlan = 'plus' | 'family';
export type Period = 'month' | 'year';

/** Something that can be bought now: a first plan, or a move from the one they have */
export interface Offer {
  plan: PaidPlan;
  period: Period;
  /** Null: at once. Else when what is paid for already ends. */
  starts: string | null;
  /** Can renew by itself; it can always be paid once */
  auto: boolean;
  credit_paise: number;
  pay_paise: number;
}

export interface PlanStatus {
  plan: 'free' | PaidPlan;
  /** Plus because the owner of their family vault pays for Family */
  from_family: boolean;
  period: Period | null;
  paid_until: string | null;
  amount_paise: number | null;
  renews: boolean;
  payment_failed: boolean;
  /** Bought already, starts later */
  next: {
    plan: PaidPlan;
    period: Period;
    starts: string;
    until: string | null;
    renews: boolean;
  } | null;
  offers: Offer[];
  /** Missing from a server older than the receipts */
  has_receipts?: boolean;
  /** Can this person buy a plan now? */
  available: boolean;
  /** With test keys: no real money */
  test: boolean;
}

type Answer = PlanStatus & { outcome?: 'ok' | 'already' };

async function ask<T>(db: SupabaseClient, body?: object): Promise<T | null> {
  const { data, error } = await db.functions.invoke(
    'subscription',
    body ? { body } : { method: 'GET' },
  );
  return error ? null : (data as T);
}

export const planStatus = (db: SupabaseClient) => ask<PlanStatus>(db);
/** What they paid, newest first; null when it can't be fetched */
export const paidBefore = async (db: SupabaseClient) =>
  (await ask<{ receipts: ReceiptFacts[] }>(db, { action: 'receipts' }))?.receipts ?? null;
export const stopPlan = (db: SupabaseClient) => ask<Answer>(db, { action: 'cancel' });

interface Paid {
  razorpay_payment_id: string;
  razorpay_signature: string;
}
interface Checkout {
  open(): void;
  on(event: 'payment.failed', then: () => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: object) => Checkout;
  }
}

let loading: Promise<boolean> | null = null;
/** Razorpay's window, fetched only when somebody buys */
function loadCheckout(): Promise<boolean> {
  loading ??= new Promise<boolean>((done) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => done(!!window.Razorpay);
    s.onerror = () => {
      s.remove();
      loading = null; // so the next try fetches it again
      done(false);
    };
    document.head.append(s);
  });
  return loading;
}

export type Bought = 'on' | 'later' | 'waiting' | 'closed' | 'declined' | 'failed' | 'already';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Opens the payment window. 'closed': they changed their mind. 'declined': the bank refused it, and they gave up. 'waiting': paid, but the bank hasn't told
 * Razorpay yet, and the plan turns on by itself when it does.
 */
export async function buy(
  db: SupabaseClient,
  user: User,
  { plan, period, starts, pay_paise }: Offer,
  /** Paid once, or renewing by itself */
  once: boolean,
  words: { name: string; about: string },
  /** What the page should show: 'paying' while Razorpay's own window is open */
  onStep: (step: 'paying' | 'checking') => void,
): Promise<{ how: Bought; status?: PlanStatus }> {
  const [made, ready] = await Promise.all([
    ask<{ outcome: 'ok' | 'already'; id: string; key_id: string }>(db, {
      action: 'start',
      plan,
      period,
      once,
    }),
    loadCheckout(),
  ]);
  if (made?.outcome === 'already') {
    return { how: 'already', status: made as unknown as PlanStatus };
  }
  if (!made || !ready || !window.Razorpay) return { how: 'failed' };
  const Razorpay = window.Razorpay;
  onStep('paying');
  let declined = false;
  const said = await new Promise<Paid | null>((done) => {
    const checkout = new Razorpay({
      key: made.key_id,
      ...(once
        ? { order_id: made.id, amount: pay_paise, currency: 'INR' }
        : { subscription_id: made.id }),
      name: words.name,
      description: words.about,
      prefill: {
        email: user.email || undefined,
        contact: user.phone ? `+${user.phone}` : undefined,
      },
      handler: (r: Paid) => done(r),
      modal: { ondismiss: () => done(null) },
    });
    // Its window says why and offers another try, so this counts only when it is closed after all
    checkout.on('payment.failed', () => (declined = true));
    checkout.open();
  });
  if (!said) return { how: declined ? 'declined' : 'closed' };
  onStep('checking');
  let status: PlanStatus | null = await ask<Answer>(db, {
    action: 'confirm',
    id: made.id,
    payment_id: said.razorpay_payment_id,
    signature: said.razorpay_signature,
  });
  const done = (s: PlanStatus | null) =>
    starts ? s?.next?.plan === plan && s.next.period === period : s?.plan === plan;
  for (let i = 0; i < 5 && !done(status); i++) {
    await wait(3000);
    status = (await planStatus(db)) ?? status;
  }
  return status && done(status) ? { how: starts ? 'later' : 'on', status } : { how: 'waiting' };
}
