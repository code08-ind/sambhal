// Usage counts (docs/01_PRD.md section 10), sent to PostHog only while "Usage analytics" is on. A made-up
// id for this phone, no account, no names, amounts or bill content: `events` is everything there is.
import Storage from 'expo-sqlite/kv-store';
import { usePrefs } from '@/prefs/store';
import { newId } from '@/sync/ids';
import { config } from './config';

interface Events {
  onboarding_completed: { language: string; mode: string; item_types_count: number };
  item_created: { source: string; has_document: boolean; category: string };
  extraction_reviewed: { engine: 'device' | 'ai'; fields_corrected_count: number };
  /** `days_before`: null for a snoozed one */
  reminder_opened: { kind: 'renewal' | 'coverage'; days_before: number | null };
  claim_started: Record<string, never>;
  claim_kit_shared: { channel: string };
  family_invite_sent: { role: string };
  family_joined: { role: string };
  paywall_viewed: { plan: string; period: string };
  simple_mode_toggled: { on: boolean };
}

const ID = 'sambhal-analytics-id';

function phoneId(): string {
  const saved = Storage.getItemSync(ID);
  if (saved) return saved;
  const id = newId();
  Storage.setItemSync(ID, id);
  return id;
}

/** Counts something. Offline, or without consent, it is simply not counted. */
export function track<E extends keyof Events>(event: E, properties: Events[E]): void {
  if (!config.posthogKey || usePrefs.getState().consents.analytics !== true) return;
  void fetch(`${config.posthogHost}/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: config.posthogKey,
      event,
      distinct_id: phoneId(),
      properties: {
        ...properties,
        app_version: config.appVersion,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    }),
  }).catch(() => undefined);
}

/** A new id next time, so counts from before and after turning it off can't be put together */
export function forgetAnalyticsId(): void {
  Storage.removeItemSync(ID);
}
