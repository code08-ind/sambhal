// Error reports to Sentry (docs/04_SYSTEM_DESIGN.md section 7). Only while "Usage analytics" is on in
// Privacy and consents, as the privacy policy says, and never with what is in somebody's bills: words
// that could be about a person are taken out, and nothing they did or opened before it is sent.
import { scrub } from '@sambhal/shared/sentry';
import * as Sentry from '@sentry/react-native';
import { usePrefs } from '@/prefs/store';
import { config } from './config';
import { forgetAnalyticsId } from './track';

let on = false;
/** Sync runs every minute: the same failure is reported once each time the app is opened */
const said = new Set<string>();

type Clean = Pick<Sentry.ErrorEvent, 'message' | 'exception' | 'contexts'> & Sentry.ErrorEvent;

/** What may leave the phone */
export function clean(event: Clean): Clean {
  const { user: _user, request: _request, extra: _extra, server_name: _name, ...rest } = event;
  const out: Clean = { ...rest, breadcrumbs: [] };
  if (out.message) out.message = scrub(out.message);
  if (out.exception?.values)
    out.exception = {
      values: out.exception.values.map((v) => ({ ...v, value: v.value && scrub(v.value) })),
    };
  // The phone's name is often its owner's
  if (out.contexts?.device) {
    const { name: _device, ...device } = out.contexts.device;
    out.contexts = { ...out.contexts, device };
  }
  return out;
}

function apply(allowed: boolean): void {
  if (!config.sentryDsn || allowed === on) return;
  on = allowed;
  if (!allowed) {
    void Sentry.close();
    return;
  }
  Sentry.init({
    dsn: config.sentryDsn,
    environment: __DEV__ ? 'development' : 'production',
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableCaptureFailedRequests: false,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend: (event) => clean(event) as Sentry.ErrorEvent,
  });
}

/** Turns reports on and off with the consent, from now on. Call once at start-up. */
export function startMonitoring(): () => void {
  let was = usePrefs.getState().consents.analytics === true;
  apply(was);
  const follow = () => {
    const now = usePrefs.getState().consents.analytics === true;
    if (was && !now) forgetAnalyticsId();
    was = now;
    apply(now);
  };
  return usePrefs.subscribe(follow);
}

/** No connection, or signed out: not a fault of the app */
const expected = (e: unknown): boolean =>
  e instanceof Error &&
  (/network request failed|failed to fetch|load failed|abort|timed? ?out/i.test(e.message) ||
    (e as { status?: number }).status === 401);

/** An error the app got over by itself, but somebody should know about. `where`: in our own words. */
export function report(e: unknown, where: string): void {
  if (!on || expected(e)) return;
  const key = `${where}|${e instanceof Error ? e.message : String(e)}`;
  if (said.has(key)) return;
  said.add(key);
  Sentry.captureException(e, { tags: { where } });
}
