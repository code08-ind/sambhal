// Settings, Reminders: a test reminder, and Android's permission to be on time
import { fireEvent, render, screen } from '@testing-library/react-native';
import { askOnTime, onTimeAllowed, sendTestReminder } from '@/notifications/native';
import { rearmReminders } from '@/reminders/ReminderHost';
import i18n from '@/lib/i18n';
import { ReminderCheck } from '../ReminderCheck';

jest.mock('@/notifications/native', () => ({
  askOnTime: jest.fn(),
  onTimeAllowed: jest.fn(),
  sendTestReminder: jest.fn(async () => undefined),
}));
jest.mock('@/reminders/ReminderHost', () => ({ rearmReminders: jest.fn(async () => undefined) }));

const button = (key: 'allowOnTime' | 'test' | 'phoneSettings') =>
  screen.queryByRole('button', { name: i18n.t(`reminders.${key}`) });

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
});

it('asks to be on time only where it is needed, then sets the reminders again', async () => {
  jest.mocked(onTimeAllowed).mockResolvedValue(false);
  jest.mocked(askOnTime).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await render(<ReminderCheck />);
  await fireEvent.press(button('allowOnTime')!);
  expect(rearmReminders).not.toHaveBeenCalled(); // came back without allowing it
  await fireEvent.press(button('allowOnTime')!);
  expect(rearmReminders).toHaveBeenCalledTimes(1);
  expect(button('allowOnTime')).toBeNull();
});

it('sends a test, then says where to look if it does not come', async () => {
  jest.mocked(onTimeAllowed).mockResolvedValue(true);
  await render(<ReminderCheck />);
  expect(button('allowOnTime')).toBeNull();
  expect(button('phoneSettings')).toBeNull();
  await fireEvent.press(button('test')!);
  expect(sendTestReminder).toHaveBeenCalledTimes(1);
  expect(button('phoneSettings')).toBeOnTheScreen();
});
