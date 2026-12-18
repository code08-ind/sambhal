// Public settings baked into the app at build time (EXPO_PUBLIC_*; see .env.example).

export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '',
  appVersion: '0.1.0',
  /** Sambhal's website, e.g. https://example.com, once the domain is confirmed (docs/Progress.md) */
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? '',
};

export const functionsUrl = () => `${config.supabaseUrl}/functions/v1`;

/** True when the build has a Supabase project to talk to */
export const isConfigured = () => config.supabaseUrl !== '' && config.supabaseKey !== '';
