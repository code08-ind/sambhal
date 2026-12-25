/**
 * The number somebody can quote about feedback they sent: SB-1A2B3C4D. Made from the message's id, so the
 * phone knows it before the message is sent. The last letters: an id from the app starts with the time.
 * supabase/functions/_shared/feedbackCopy.ts does the same.
 */
export const ticketNumber = (id: string) => `SB-${id.replace(/-/g, '').slice(-8).toUpperCase()}`;
