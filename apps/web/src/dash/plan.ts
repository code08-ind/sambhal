// Buying and stopping a plan (03_API_DESIGN.md section 10.1). The server decides everything; Razorpay's own
// window takes the payment, so card and UPI details never touch this page.
import type { SupabaseClient, User } from '@supabase/supabase-js';

export type PaidPlan = 'plus' | 'family';
export type Period = 'month' | 'year';

export interface PlanStatus {
  plan: 'free' | PaidPlan;
  /** Plus because the owner of their family vault pays for Family */
  from_family: boolean;
  period: Period | null;
  paid_until: string | null;
  amount_paise: number | null;
  renews: boolean;
  payment_failed: boolean;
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

export type Bought = 'on' | 'waiting' | 'closed' | 'declined' | 'failed' | 'already';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Opens the payment window. 'closed': they changed their mind. 'declined': the bank refused it, and they gave up. 'waiting': paid, but the bank hasn't told
 * Razorpay yet, and the plan turns on by itself when it does.
 */
export async function buy(
  db: SupabaseClient,
  user: User,
  plan: PaidPlan,
  period: Period,
  words: { name: string; about: string },
  /** What the page should show: 'paying' while Razorpay's own window is open */
  onStep: (step: 'paying' | 'checking') => void,
): Promise<{ how: Bought; status?: PlanStatus }> {
  const [made, ready] = await Promise.all([
    ask<{ outcome: 'ok' | 'already'; subscription_id: string; key_id: string }>(db, {
      action: 'start',
      plan,
      period,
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
      subscription_id: made.subscription_id,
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
    subscription_id: made.subscription_id,
    payment_id: said.razorpay_payment_id,
    signature: said.razorpay_signature,
  });
  for (let i = 0; i < 5 && status?.plan !== plan; i++) {
    await wait(3000);
    status = (await planStatus(db)) ?? status;
  }
  return status?.plan === plan ? { how: 'on', status } : { how: 'waiting' };
}
