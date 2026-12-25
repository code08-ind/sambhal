import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { Db } from '@/db/types';
import { ReminderSettingsScreen } from '@/features/settings/ReminderSettingsScreen';
import { callFunction } from '@/lib/functions';
import { supabase } from '@/lib/supabase';
import { memoryDb } from '@/test/memoryDb';
import { DigestScreen } from '../DigestScreen';
import { type MessageStatus, useMessages } from '../store';
import { WhatsAppRemindersScreen } from '../WhatsAppRemindersScreen';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('expo-router', () => ({
  useNavigation: () => ({ reset: jest.fn() }),
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn(), auth: {} } }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));

const call = jest.mocked(callFunction);
const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const status: MessageStatus = {
  email: { available: true, address: 'amit@example.com' },
  whatsapp: { available: true },
  digest_on: false,
  digest_language: 'en',
  wa_on: true,
  wa_kinds: ['warranty'],
  linked: true,
  phone: '919800000210',
};
const serve = (s: Partial<MessageStatus> | null, outcome = 'sent') =>
  call.mockImplementation(async (_path, method) =>
    s === null ? null : Response.json(method === 'POST' ? { outcome } : { ...status, ...s }),
  );
const press = async (role: 'button' | 'switch' | 'radio' | 'checkbox', name: string | RegExp) =>
  act(async () => void fireEvent.press(screen.getByRole(role, { name })));
const show = async (ui: React.ReactElement) => {
  await render(ui);
  await act(async () => undefined);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDb = memoryDb();
  useMessages.setState({ status: null });
  rpc.mockResolvedValue({ data: {}, error: null });
  serve({});
});

it('turns the summary on, changes its language, and sends a sample', async () => {
  await show(<DigestScreen />);
  expect(screen.getByText('amit@example.com')).toBeOnTheScreen();
  await press('switch', 'Email me once a month');
  expect(rpc).toHaveBeenLastCalledWith('message_prefs_set', {
    change: { digest_on: true, digest_language: 'en' },
  });
  expect(screen.getByRole('switch', { name: 'Email me once a month' })).toBeChecked();
  await press('radio', 'हिंदी');
  expect(rpc).toHaveBeenLastCalledWith('message_prefs_set', { change: { digest_language: 'hi' } });
  await press('button', 'Email me a sample');
  expect(call).toHaveBeenLastCalledWith('message-settings', 'POST', { sample: true });
});

it('takes a change back when it could not be saved', async () => {
  rpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
  await show(<DigestScreen />);
  await press('switch', 'Email me once a month');
  expect(screen.getByRole('switch', { name: 'Email me once a month' })).not.toBeChecked();
});

it('offline: says so, and tries again', async () => {
  serve(null);
  await show(<DigestScreen />);
  expect(screen.getByText('Connect to the internet to change this.')).toBeOnTheScreen();
  serve({});
  await press('button', 'Try again');
  expect(screen.getByText('amit@example.com')).toBeOnTheScreen();
});

it('WhatsApp: picks what about, and keeps at least one', async () => {
  await show(<WhatsAppRemindersScreen />);
  expect(screen.getByText(/210$/)).toBeOnTheScreen();
  expect(screen.queryByText(/98000/)).toBeNull();
  await press('checkbox', 'Warranties ending');
  expect(rpc).not.toHaveBeenCalled();
  await press('checkbox', 'Renewals');
  expect(rpc).toHaveBeenLastCalledWith('message_prefs_set', {
    change: { wa_kinds: ['warranty', 'renewal'] },
  });
  await press('switch', 'Send reminders on WhatsApp');
  expect(screen.queryByText('Remind me about')).toBeNull();
});

it('WhatsApp: links first', async () => {
  serve({ linked: false, phone: null, wa_on: false });
  await show(<WhatsAppRemindersScreen />);
  expect(screen.queryByRole('switch')).toBeNull();
  await press('button', 'Link WhatsApp');
  expect(screen.getByRole('button', { name: 'Not now' })).toBeOnTheScreen();
});

it('Settings - Reminders leads there only when the server can send', async () => {
  serve({ email: { available: false, address: null }, whatsapp: { available: false } });
  await show(<ReminderSettingsScreen />);
  expect(screen.queryByRole('button', { name: /^WhatsApp reminders/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /^Monthly summary/ })).toBeNull();
  await act(async () => useMessages.setState({ status }));
  await press('button', 'Monthly summary, Off');
  expect(router.push).toHaveBeenLastCalledWith('/settings/monthly-summary');
  await press('button', 'WhatsApp reminders, On');
  expect(router.push).toHaveBeenLastCalledWith('/settings/whatsapp-reminders');
});

it('without a paid plan both say so, and lead to the plans', async () => {
  serve({
    email: { available: false, paid_only: true, address: 'amit@example.com' },
    whatsapp: { available: false, paid_only: true },
  });
  await show(<ReminderSettingsScreen />);
  await press('button', /^Monthly summary/);
  expect(router.push).toHaveBeenLastCalledWith('/settings/monthly-summary');
  await press('button', /^WhatsApp reminders/);
  expect(router.push).toHaveBeenLastCalledWith('/settings/whatsapp-reminders');
  await act(async () => screen.unmount());

  for (const [page, says] of [
    [<DigestScreen key="d" />, 'This comes with a paid plan'],
    [<WhatsAppRemindersScreen key="w" />, "You've used your free WhatsApp reminders"],
  ] as const) {
    await show(page);
    expect(screen.getByText(says)).toBeOnTheScreen();
    expect(screen.queryByRole('switch')).toBeNull();
    await press('button', 'See plans');
    expect(router.push).toHaveBeenLastCalledWith('/plans');
    await act(async () => screen.unmount());
  }
});
