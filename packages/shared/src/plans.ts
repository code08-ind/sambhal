/** Items the free plan backs up (01_PRD.md items.cloud_limit; item_cloud_limit() on the server) */
export const FREE_ITEM_LIMIT = 10;

/**
 * What the paid plans cost, in paise (01_PRD.md section 6). The server charges by its own copy, in
 * supabase/functions/_shared/razorpay.ts; a test there checks that they are the same.
 */
export const PLAN_PRICES = {
  plus: { month: 12900, year: 99900 },
  family: { month: 24900, year: 199900 },
} as const;

/** What a year costs less than twelve months, in whole percent */
export const yearlySaving = (plan: keyof typeof PLAN_PRICES) =>
  Math.round((1 - PLAN_PRICES[plan].year / (PLAN_PRICES[plan].month * 12)) * 100);
