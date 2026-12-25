/** Items the free plan backs up (01_PRD.md items.cloud_limit; item_cloud_limit() on the server) */
export const FREE_ITEM_LIMIT = 5;

/**
 * What else the free plan has (the owner's decisions of 25 December 2026). `voice` and `kits` are tries: once,
 * not every month. The tries of AI and WhatsApp are counted by the server (20261226100000_free_plan_tries.sql).
 */
export const FREE = {
  renewals: 5,
  voice: 5,
  kits: 2,
  privateItems: 1,
  aiTries: 5,
  forwarded: 3,
} as const;

/**
 * What the paid plans cost, in paise (01_PRD.md section 6). The server charges by its own copy, in
 * supabase/functions/_shared/razorpay.ts; a test there checks that they are the same.
 */
export const PLAN_PRICES = {
  plus: { month: 12900, year: 119900 },
  family: { month: 24900, year: 249900 },
} as const;

/**
 * The day to show for a plan, as YYYY-MM-DD in India. A paid period ends at midnight there (18:30 UTC): a plan
 * that renews does so on the day that starts then; one that ends has the day before as its last.
 */
export function planDay(paidUntil: string, renews: boolean): string {
  const india = Date.parse(paidUntil) + 330 * 60_000;
  return new Date(renews ? india : india - 1).toISOString().slice(0, 10);
}

/** What a year costs less than twelve months, in whole percent */
export const yearlySaving = (plan: keyof typeof PLAN_PRICES) =>
  Math.round((1 - PLAN_PRICES[plan].year / (PLAN_PRICES[plan].month * 12)) * 100);
