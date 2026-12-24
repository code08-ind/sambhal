// Settings baked in at build time (.env.example)
export const site = {
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  /** example.com can't receive mail; publishing stops until this is set (scripts/check-settings.mjs) */
  contact: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'privacy@example.com',
  playUrl: process.env.NEXT_PUBLIC_PLAY_URL || null,
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL || null,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || null,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_KEY || null,
  /** Where bill files are (R2_ENDPOINT). Until it is set the dashboard has no files. */
  filesUrl: process.env.NEXT_PUBLIC_FILES_URL || null,
};

export type Lang = 'en' | 'hi';
export const pages = [
  '',
  'privacy',
  'terms',
  'refunds',
  'support',
  'delete-account',
  'feedback',
  'join',
  'app',
  's',
  'stop-emails',
] as const;
export type PageName = (typeof pages)[number];

/** '/privacy' in English, '/hi/privacy' in Hindi */
export const href = (lang: Lang, page: PageName) =>
  lang === 'hi' ? `/hi${page ? `/${page}` : ''}` : `/${page}`;
