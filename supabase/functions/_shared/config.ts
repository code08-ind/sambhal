/** Oldest device database schema the server can sync with (03_API_DESIGN.md section 2.2) */
export const MIN_SCHEMA_VERSION = 1;
/** Oldest app version that may sync; returned in 426 responses */
export const MIN_APP_VERSION = '0.1.0';

/** Tables a device may push (03_API_DESIGN.md section 4.1) */
export const PUSHABLE_TABLES = [
  'profiles',
  'items',
  'documents',
  'coverages',
  'renewals',
  'service_events',
  'claims',
  'claim_events',
] as const;
