import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import i18n from '@/lib/i18n';
import { useBackup } from '@/features/backup/store';
import { putFile } from '@/features/capture/native';
import { callFunction } from '@/lib/functions';
import { FeedbackScreen } from '../FeedbackScreen';
import { flushFeedback, useFeedback } from '../model';

jest.mock('@/db/client', () => ({ db: {} }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/features/capture/native', () => ({
  ...jest.requireActual('@/features/capture/native'),
  pickPhoto: jest.fn(async () => ({ uri: 'file:///s.jpg', mime: 'image/jpeg', name: 's.jpg' })),
  fileInfo: jest.fn(() => ({ bytes: 9, data: new Uint8Array() })),
  sha256: jest.fn(async () => 'd'.repeat(64)),
  fileExists: jest.fn(() => true),
  putFile: jest.fn(async () => 200),
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true } }));
const mockInsert = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { from: () => ({ insert: mockInsert }) } }));

const write = (message: string) =>
  fireEvent.changeText(screen.getByLabelText('Your message'), message);
const send = () => fireEvent.press(screen.getByRole('button', { name: 'Send feedback' }));

beforeEach(async () => {
  jest.clearAllMocks();
  mockInsert.mockResolvedValue({ error: null });
  useFeedback.setState({ entries: [] });
  useBackup.setState({ status: null });
  useSession.setState({
    session: { user: { id: 'u1', email: 'amit.k@gmail.com' } } as never,
    ready: true,
  });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('checks the form, then sends the message with the phone’s details', async () => {
  await render(<FeedbackScreen />);
  await fireEvent.changeText(screen.getByLabelText('Reply email (optional)'), 'amit');
  await send();
  expect(screen.getByText('Write a few words')).toBeOnTheScreen();
  expect(screen.getByText('This email looks wrong')).toBeOnTheScreen();
  expect(mockInsert).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('radio', { name: 'Idea' }));
  await write('  Show AMC visits on the Calendar ');
  await fireEvent.changeText(screen.getByLabelText('Reply email (optional)'), '');
  await send();
  expect(mockInsert).toHaveBeenCalledWith(
    expect.objectContaining({
      user_id: 'u1',
      kind: 'idea',
      message: 'Show AMC visits on the Calendar',
      reply_email: null,
      language: 'en',
    }),
  );
  expect(screen.getByText('Thank you')).toBeOnTheScreen();
  expect(screen.getByText(/· Sent$/)).toBeOnTheScreen();
});

it('keeps a message written offline and sends it once later', async () => {
  mockInsert.mockResolvedValue({ error: { code: '' } });
  await render(<FeedbackScreen />);
  await write('It crashed');
  await send();
  expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  expect(screen.getByText(/· Waiting to send$/)).toBeOnTheScreen();
  // It had arrived after all: the server says it already has it
  mockInsert.mockResolvedValue({ error: { code: '23505' } });
  await act(async () => expect(await flushFeedback()).toBe(0));
  mockInsert.mockClear();
  await flushFeedback();
  expect(mockInsert).not.toHaveBeenCalled();
});

it('sends a message once when two syncs come together', async () => {
  await render(<FeedbackScreen />);
  mockInsert.mockResolvedValue({ error: { code: 'offline' } });
  await write('Only once');
  await send();
  mockInsert.mockClear();
  mockInsert.mockResolvedValue({ error: null });
  await act(async () => {
    expect(await Promise.all([flushFeedback(), flushFeedback()])).toEqual([0, 0]);
  });
  expect(mockInsert).toHaveBeenCalledTimes(1);
});

it('sends a picture after the message, once there is file storage', async () => {
  const ask = jest.mocked(callFunction);
  const { unmount } = await render(<FeedbackScreen />);
  expect(screen.queryByRole('button', { name: 'Add a screenshot' })).toBeNull();
  await unmount();

  useBackup.setState({ status: { available: true } });
  await render(<FeedbackScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a screenshot' }));
  expect(await screen.findByRole('button', { name: 'Remove the screenshot' })).toBeTruthy();
  await write('It looks like this');
  ask.mockResolvedValue(null); // the connection goes after the message
  await send();
  const [entry] = useFeedback.getState().entries;
  expect(entry).toMatchObject({ sent: false, picture: { uri: 'file:///s.jpg', bytes: 9 } });

  mockInsert.mockResolvedValue({ error: { code: '23505' } });
  for (const status of [401, 429, 503]) {
    ask.mockResolvedValue(new Response('{}', { status }));
    await act(async () => expect(await flushFeedback()).toBe(1)); // later, not never
  }

  const place = { upload_url: 'https://files.example/x', headers: { a: 'b' } };
  ask.mockResolvedValue(new Response(JSON.stringify(place), { status: 200 }));
  await act(async () => expect(await flushFeedback()).toBe(0));
  expect(ask).toHaveBeenLastCalledWith('feedback-screenshot', 'POST', {
    feedback_id: entry!.id,
    mime_type: 'image/jpeg',
    bytes: 9,
    sha256: 'd'.repeat(64),
  });
  expect(putFile).toHaveBeenCalledWith(
    place.upload_url,
    place.headers,
    'file:///s.jpg',
    expect.any(Function),
  );
});
