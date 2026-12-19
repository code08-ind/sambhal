import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  ExpoSpeechRecognitionModule as Speech,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { useCapture } from '@/features/capture/draft';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { listItems } from '@/features/items/model';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { VoiceScreen } from '../VoiceScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('@/data/changes', () => ({
  ...jest.requireActual('@/data/changes'),
  useToday: () => '2026-12-05',
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn(), syncNow: jest.fn() }));

const speech = jest.mocked(Speech);
const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
const SENTENCE =
  'bought a Sony TV from Reliance Digital yesterday for 54,990 with 18 months warranty';

/** The phone's side: the newest listener for each event */
const listeners: Record<string, (e: unknown) => void> = {};
const phone = (event: string, payload?: unknown) => act(async () => listeners[event]?.(payload));
const hear = (transcript: string) => phone('result', { results: [{ transcript }], isFinal: false });
const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(useSpeechRecognitionEvent).mockImplementation((event, listener) => {
    listeners[event] = listener as (e: unknown) => void;
  });
  speech.getPermissionsAsync.mockResolvedValue({ granted: false } as never);
  speech.requestPermissionsAsync.mockResolvedValue({ granted: true } as never);
  speech.supportsOnDeviceRecognition.mockReturnValue(false);
  mockDb = memoryDb();
  mockDb
    .insert(vaults)
    .values({
      id: VAULT,
      kind: 'personal',
      name: 'Me',
      owner_id: USER,
      created_at: 'x',
      updated_at: 'x',
      server_seq: 1,
    })
    .run();
  useSession.setState({ session: { user: { id: USER } } as never, ready: true });
  useCapture.setState({ draft: null });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('explains first, then listens, and fills the form with what was said', async () => {
  await render(<VoiceScreen />);
  expect(speech.start).not.toHaveBeenCalled();
  expect(screen.getByText(/the sound goes to Google or Apple/)).toBeOnTheScreen();
  await tap('Start speaking');
  expect(speech.start).toHaveBeenCalledWith(
    expect.objectContaining({ lang: 'en-IN', requiresOnDeviceRecognition: false }),
  );
  await hear('bought a Sony TV');
  expect(screen.getByText('Listening…')).toBeOnTheScreen();
  await hear(SENTENCE);
  await hear(''); // some phones end with an empty result
  await phone('end');
  for (const s of ['Sony TV', 'Reliance Digital', '4 Dec 2026', '₹54,990', '18 months warranty'])
    expect(screen.getByText(s)).toBeOnTheScreen();
  await tap('Looks right');
  expect(router.replace).toHaveBeenCalledWith('/capture/review');

  const draft = useCapture.getState().draft!;
  await screen.unmount();
  await render(<ItemFormScreen draft={draft} />);
  expect(screen.getByText('From what you said. Please check it.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Item name')).toHaveDisplayValue('Sony TV');
  expect(screen.getByRole('radio', { name: 'Electronics' })).toBeChecked();
  expect(screen.getAllByLabelText('From what you said').length).toBeGreaterThan(0);
  await tap('Save');
  const [item] = listItems(mockDb, '2026-12-05');
  expect(item).toMatchObject({
    name: 'Sony TV',
    category: 'electronics',
    brand: 'Sony',
    store_name: 'Reliance Digital',
    purchase_date: '2026-12-04',
    price_paise: 5499000,
    source: 'voice',
    notes: null, // the sentence isn't kept
  });
  expect(item?.lead?.ends_on).toBe('2028-06-03');
});

it('listens at once when the microphone is already allowed, on the phone itself if it can', async () => {
  speech.getPermissionsAsync.mockResolvedValue({ granted: true } as never);
  speech.supportsOnDeviceRecognition.mockReturnValue(true);
  speech.getSupportedLocales.mockResolvedValue({ locales: [], installedLocales: ['en-IN'] });
  await render(<VoiceScreen />);
  expect(speech.start).toHaveBeenCalledWith(
    expect.objectContaining({ requiresOnDeviceRecognition: true }),
  );
  // It can't after all: ask its service instead, once
  await phone('error', { error: 'language-not-supported' });
  await phone('end');
  expect(speech.start).toHaveBeenLastCalledWith(
    expect.objectContaining({ requiresOnDeviceRecognition: false }),
  );
  await phone('error', { error: 'language-not-supported' });
  await phone('end');
  expect(speech.start).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('alert')).toHaveTextContent(/can't understand this language/);
});

it('starts again when the language changes half way', async () => {
  await render(<VoiceScreen />);
  await tap('Start speaking');
  await hear('bought a');
  await fireEvent.press(screen.getByRole('radio', { name: 'हिंदी' }));
  expect(speech.abort).toHaveBeenCalled();
  await hear('late words'); // from the one being dropped
  await phone('error', { error: 'aborted' });
  expect(speech.start).toHaveBeenCalledTimes(1);
  await phone('end');
  expect(speech.start).toHaveBeenLastCalledWith(expect.objectContaining({ lang: 'hi-IN' }));
  expect(screen.queryByText(/late words/)).toBeNull();
  await hear('कल क्रोमा से पंखा लिया');
  await phone('end');
  expect(screen.getByText('Croma')).toBeOnTheScreen();
});

it.each([
  ['no-speech', /didn't hear anything/],
  ['network', /needs the internet/],
  ['busy', /didn't work/],
])('says why it stopped: %s', async (error, message) => {
  await render(<VoiceScreen />);
  await tap('Start speaking');
  await phone('error', { error });
  await phone('end');
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  await tap('Start speaking'); // and it can be tried again
  expect(speech.start).toHaveBeenCalledTimes(2);
});

it('leads to the settings when the microphone is refused, and lets go when closed', async () => {
  speech.requestPermissionsAsync.mockResolvedValueOnce({ granted: false } as never);
  await render(<VoiceScreen />);
  await tap('Start speaking');
  expect(speech.start).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Open phone settings' })).toBeOnTheScreen();
  await tap('Start speaking');
  expect(speech.start).toHaveBeenCalledTimes(1);
  await screen.unmount();
  expect(speech.abort).toHaveBeenCalled();
});
