// What each part of the app does, for the Docs page and the search box. Only what works today: sending
// bills by WhatsApp or email, and reminders on WhatsApp, are left out until they are switched on.
// Prices are left out too: this page may be opened from the app (Google Play's rules).
export const TOPICS = [
  'add-bill',
  'share-to-sambhal',
  'voice',
  'ai-reading',
  'sign-in',
  'find',
  'warranties',
  'calendar',
  'service-history',
  'insights',
  'sold',
  'reminders',
  'renewals',
  'quiet-hours',
  'no-reminder',
  'monthly-email',
  'claim',
  'claim-status',
  'is-this-covered',
  'complaint-letter',
  'service-centres',
  'family-vault',
  'family-roles',
  'family-things',
  'simple-mode',
  'backup',
  'app-lock',
  'extra-private',
  'export',
  'consents',
  'delete-account',
  'share-link',
  'resale-pdf',
  'web-dashboard',
  'plans',
  'language-theme',
  'help',
] as const;
export type TopicId = (typeof TOPICS)[number];

export interface Topic {
  id: TopicId;
  title: string;
  /** What it is for, in a sentence or two */
  about: string;
  /** How to do it, in order */
  steps?: readonly string[];
  /** Good to know */
  notes?: readonly string[];
  /** Other words people may search for. Never shown. */
  words: string;
}
export interface Group {
  id: string;
  title: string;
  topics: readonly Topic[];
}
