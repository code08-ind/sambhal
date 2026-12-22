// Nothing leaves the phone without the consent, and never anything personal with it
import * as Sentry from '@sentry/react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CrashScreen } from '@/features/shell/CrashScreen';
import { usePrefs } from '@/prefs/store';
import { SyncHttpError } from '@/sync/api';
import { clean, report, startMonitoring } from '../monitoring';
import { track } from '../track';

jest.mock('../config', () => ({
  config: {
    sentryDsn: 'https://k@o1.ingest.de.sentry.io/1',
    posthogKey: 'phc_test',
    posthogHost: 'https://eu.example',
    appVersion: '0.1.0',
  },
  functionsUrl: () => '',
  isConfigured: () => false,
}));

const allow = (analytics: boolean) => usePrefs.getState().setConsents({ analytics });
const sent = jest.fn(async (_url: string, _init: RequestInit) => new Response());
const captured = Sentry.captureException as jest.Mock;
let stop: () => void;

beforeEach(() => {
  jest.clearAllMocks();
  globalThis.fetch = sent as never;
  usePrefs.getState().setConsents({});
  stop = startMonitoring();
});
afterEach(() => {
  allow(false);
  stop();
});

it('is off until the consent is on, and off again after', () => {
  report(new Error('one'), 'test');
  track('claim_started', {});
  expect(Sentry.init).not.toHaveBeenCalled();
  expect(captured).not.toHaveBeenCalled();
  expect(sent).not.toHaveBeenCalled();
  allow(true);
  expect(Sentry.init).toHaveBeenCalledTimes(1);
  allow(false);
  expect(Sentry.close).toHaveBeenCalledTimes(1);
  report(new Error('two'), 'test');
  expect(captured).not.toHaveBeenCalled();
});

it('reports a failure once, and not a missing connection', () => {
  allow(true);
  report(new Error('three'), 'sync');
  report(new Error('three'), 'sync');
  expect(captured).toHaveBeenCalledTimes(1);
  report(new TypeError('Network request failed'), 'sync');
  report(new SyncHttpError(401, 'unauthenticated', 'Not signed in'), 'sync');
  expect(captured).toHaveBeenCalledTimes(1);
});

it('takes out what could be about a person', () => {
  const out = clean({
    type: undefined,
    user: { email: 'asha@example.com', ip_address: '1.2.3.4' },
    request: { url: 'https://x/s/token' },
    extra: { bill: 'Asha' },
    breadcrumbs: [{ message: 'opened Asha’s fridge' }],
    contexts: { device: { name: 'Asha’s phone', model: 'A14' } },
    exception: {
      values: [{ type: 'Error', value: 'Failed query: insert into items params: Asha,9876543210' }],
    },
  });
  expect(JSON.stringify(out)).not.toMatch(/asha|98765|1\.2\.3\.4|token/i);
  expect(out.contexts?.device?.model).toBe('A14');
  expect(out.exception?.values?.[0]?.value).toContain('insert into items');
});

it('counts with a made-up id, which changes after turning it off', () => {
  allow(true);
  track('simple_mode_toggled', { on: true });
  const id = () => JSON.parse(String(sent.mock.lastCall![1].body)).distinct_id as string;
  const first = id();
  track('claim_started', {});
  expect(id()).toBe(first);
  allow(false);
  allow(true);
  track('claim_started', {});
  expect(id()).not.toBe(first);
});

it('shows a way on when a screen crashes, and reports it', async () => {
  allow(true);
  const retry = jest.fn(async () => undefined);
  await render(<CrashScreen error={new Error('broken screen')} retry={retry} />);
  expect(screen.getByText('Something went wrong')).toBeOnTheScreen();
  expect(captured).toHaveBeenCalledWith(expect.any(Error), { tags: { where: 'screen' } });
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalled();
});
