// Public settings baked into the app at build time (EXPO_PUBLIC_*; see .env.example).

import { version } from '../../package.json';

export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
  /** From package.json, the one place it is written (app.config.ts reads it too) */
  appVersion: version,
  /** Sambhal's website, e.g. https://example.com, once the domain is confirmed (docs/Progress.md) */
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? '',
  /** Error reports and usage counts, only with consent (monitoring.ts, track.ts); empty: off */
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com',
};

export const functionsUrl = () => `${config.supabaseUrl}/functions/v1`;

/** True when the build has a Supabase project to talk to */
export const isConfigured = () => config.supabaseUrl !== '' && config.supabaseKey !== '';
