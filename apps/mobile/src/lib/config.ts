// Public settings baked into the app at build time (EXPO_PUBLIC_*; see .env.example).

import { version } from '../../package.json';

export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
  /** From package.json, the one place it is written (app.config.ts reads it too) */
  appVersion: version,
  /** Sambhal's website, https://sambhal.roznio.com, once it is published (docs/Progress.md) */
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? '',
  /** Asks the website whether a person is asking before a log-in code is sent (auth/captcha.tsx) */
  captcha: process.env.EXPO_PUBLIC_CAPTCHA === '1',
  /** Error reports and usage counts, only with consent (monitoring.ts, track.ts); empty: off */
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
};

/**
 * A page of the website, opened from the app. The mark makes the website leave out its prices and log-in
 * (apps/web/src/components/themeStart.ts): Google Play allows no way from the app to a payment outside it.
 */
export const sitePage = (language: 'en' | 'hi', page: string) => {
  const [path, hash] = page.split('#');
  return `${config.siteUrl}${language === 'hi' ? '/hi' : ''}/${path}${path!.includes('?') ? '&' : '?'}from=app${hash ? `#${hash}` : ''}`;
};

export const functionsUrl = () => `${config.supabaseUrl}/functions/v1`;

/** True when the build has a Supabase project to talk to */
export const isConfigured = () => config.supabaseUrl !== '' && config.supabaseKey !== '';
