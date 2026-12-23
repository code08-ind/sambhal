// What a person can say yes to (FR-SET-1)
export type ConsentPurpose = 'ai_processing' | 'email_ingest' | 'analytics';
export const consentPurposes: readonly ConsentPurpose[] = [
  'ai_processing',
  'email_ingest',
  'analytics',
];
/** Which privacy notice the user saw when choosing (bump when the notice changes) */
export const NOTICE_VERSION = '2026-12-v3';
