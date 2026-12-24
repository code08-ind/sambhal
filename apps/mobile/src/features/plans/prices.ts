// Plans and prices (01_PRD.md section 6), in paise. They are sold on the website, never here: Google Play
// wants its own payment for anything sold inside an app.
import { PLAN_PRICES, yearlySaving } from '@sambhal/shared';

export type Period = 'monthly' | 'yearly';
export const plans = ['free', 'plus', 'family'] as const;
export type Plan = (typeof plans)[number];

export const price = (plan: Plan, period: Period): number =>
  plan === 'free' ? 0 : PLAN_PRICES[plan][period === 'yearly' ? 'year' : 'month'];

/** What a year costs less than twelve months, in whole percent */
export const saving = (plan: Plan) => (plan === 'free' ? 0 : yearlySaving(plan));
