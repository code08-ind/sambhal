import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useSession } from '@/auth/session';
import i18n from '@/lib/i18n';
import { FeedbackScreen } from '../FeedbackScreen';
import { flushFeedback, useFeedback } from '../model';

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
