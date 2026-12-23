// Plans and prices (01_PRD.md section 6), in paise. Payment comes with the Play Store (FR-SET-5);
// the store's own prices are shown then.
export type Period = 'monthly' | 'yearly';
export const plans = ['free', 'plus', 'family'] as const;
export type Plan = (typeof plans)[number];

export const prices: Record<Plan, Record<Period, number>> = {
  free: { monthly: 0, yearly: 0 },
  plus: { monthly: 7900, yearly: 59900 },
  family: { monthly: 12900, yearly: 109900 },
};

/** What a year costs less than twelve months, in whole percent */
export const saving = (plan: Plan) =>
  prices[plan].monthly
    ? Math.round((1 - prices[plan].yearly / (prices[plan].monthly * 12)) * 100)
    : 0;

/** Turned on with the Play Store payment; until then nothing can be bought and the screens say so */
export const PAYMENT_OPEN = false;
