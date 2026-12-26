// Settings baked in at build time (.env.example)
export const site = {
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  /** example.com can't receive mail; publishing stops until this is set (scripts/check-settings.mjs) */
  contact: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'privacy@example.com',
  /**
   * Who sells the plans, and who answers complaints, as the law asks to be shown. In brackets until
   * they are set, and publishing stops until then (scripts/check-settings.mjs).
   */
  seller: {
    /** The registered business (Udyam), a sole proprietorship of the person named below */
    business: 'Roznio',
    name: process.env.NEXT_PUBLIC_SELLER_NAME || '[Seller’s legal name]',
    address: process.env.NEXT_PUBLIC_SELLER_ADDRESS || '[Address]',
    phone: process.env.NEXT_PUBLIC_SELLER_PHONE || '[Phone number]',
    /** A person's name; reached at the seller's email and phone */
    officer: process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER || '[Grievance officer’s name]',
  },
  playUrl: process.env.NEXT_PUBLIC_PLAY_URL || null,
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL || null,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || null,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_KEY || null,
  /** Cloudflare Turnstile's site key, which is public. Until it is set nobody is asked (captcha.ts). */
  turnstileKey: process.env.NEXT_PUBLIC_TURNSTILE_KEY || null,
  /** Where bill files are (R2_ENDPOINT). Until it is set the dashboard has no files. */
  filesUrl: process.env.NEXT_PUBLIC_FILES_URL || null,
};

export type Lang = 'en' | 'hi';
export const pages = [
  '',
  'privacy',
  'terms',
  'refunds',
  'fair-design',
  'about',
  'contact',
  'docs',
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
