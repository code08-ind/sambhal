import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { pickToday } from '@/test/pickToday';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { AddSheet } from '@/features/capture/AddSheet';
import { useAddSheet } from '@/features/capture/actions';
import { documentsFor } from '@/features/capture/documents';
import { useCapture } from '@/features/capture/draft';
import * as native from '@/features/capture/native';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { listItems } from '@/features/items/model';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { ToReviewCard } from '../ForwardCard';
import { ForwardedScreen } from '../ForwardedScreen';
import { ForwardingHost } from '../ForwardingHost';
import { ForwardingSettingsScreen } from '../ForwardingSettingsScreen';
import {
  type ForwardedBill,
  type ForwardingStatus,
  maskPhone,
  markForwarded,
  showPhone,
  syncForwarded,
  useForwarding,
} from '../model';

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
  useNavigation: () => ({ reset: jest.fn() }),
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/features/capture/native', () => ({
  ...jest.requireActual('@/features/capture/native'),
  readImageText: jest.fn(async () => ''),
  sha256: jest.fn(async () => 'b'.repeat(64)),
  fileInfo: jest.fn(() => ({ bytes: 1000, data: new Uint8Array() })),
  keepFile: jest.fn((_u: string, name: string) => `file:///docs/bills/${name}`),
  downloadBill: jest.fn(),
}));

// The server: rows in forwarded_bills, consents written, and what whatsapp-link answers
const mockServer = {
  bills: [] as (ForwardedBill & { state: string; item_id?: string | null })[],
  consents: [] as unknown[],
  unlinked: 0,
  online: true,
  status: {} as ForwardingStatus,
};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (_fn: string, { fresh }: { fresh: boolean }) => {
      if (!mockServer.online) return { data: null, error: { code: '' } };
      const address = `amit.${fresh ? 'newone' : 'k7x2q9'}@bills.example.com`;
      mockServer.status = { ...mockServer.status, email: { available: true, address } };
      return { data: null, error: null };
    },
    from: (table: string) => {
      const down = { data: null, error: { code: 'offline' } };
      const answer = (value: () => object) => Promise.resolve(mockServer.online ? value() : down);
      if (table === 'consents') {
        return {
          insert: (row: unknown) =>
            answer(() => {
              mockServer.consents.push(row);
              return { error: null };
            }),
        };
      }
      if (table === 'whatsapp_links') {
        return {
          delete: () => ({
            eq: () =>
              answer(() => {
                mockServer.unlinked++;
                return { error: null };
              }),
          }),
        };
      }
      const list = {
        eq: () => list,
        order: () => list,
        limit: () =>
          answer(() => ({ data: mockServer.bills.filter((b) => b.state === 'new'), error: null })),
      };
      return {
        select: () => list,
        update: (mark: object) => ({
          eq: (_c: string, id: string) =>
            answer(() => {
              Object.assign(
                mockServer.bills.find((b) => b.id === id)!,
                mark,
              );
              return { error: null };
            }),
        }),
      };
    },
  },
}));
jest.mock('@/lib/functions', () => ({
  functionRequest: async (path: string) => ({ url: `https://x/${path}`, headers: {} }),
  callFunction: async (path: string, method = 'GET') =>
    mockServer.online && path !== 'ai-extract'
      ? {
          ok: true,
          json: async () =>
            method === 'POST'
              ? { open_url: 'https://wa.me/918000000000?text=LINK%20K7X2Q9' }
              : mockServer.status,
        }
      : null,
}));

const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
const status = (over: Partial<ForwardingStatus> = {}): ForwardingStatus => ({
  available: true,
  number: '918000000000',
  linked: true,
  phone: '919876543210',
  linked_at: '2026-12-01T10:00:00Z',
  used: 4,
  limit: 10,
  ...over,
});
const bill = (over: Partial<ForwardedBill>) => ({
  id: 'b1',
  channel: 'whatsapp' as const,
  title: 'invoice_4471.pdf',
  body: null,
  file_name: 'invoice_4471.pdf',
  mime_type: 'application/pdf' as const,
  received_at: '2026-12-04T06:00:00Z',
  state: 'new',
  ...over,
});
const ORDER = 'Your Croma order 4471 is confirmed\nLG Washing Machine\nGrand Total: Rs. 32,990.00';
const order = bill({
  id: 'b2',
  title: 'Your Croma order 4471 is confirmed',
  body: ORDER,
  file_name: null,
  mime_type: null,
});

beforeEach(async () => {
  jest.clearAllMocks();
  Object.assign(mockServer, { bills: [], consents: [], unlinked: 0, online: true });
  mockServer.status = status();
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
  useForwarding.getState().clear();
  useCapture.setState({ draft: null });
  useToast.setState({ toast: null });
  useAddSheet.setState({ open: false, attachTo: null });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('numbers', () => {
  it('shows ours and hides most of theirs', () => {
    expect(showPhone('918000000000')).toBe('+91 80000 00000');
    expect(maskPhone('919876543210')).toBe('+91 98••• ••210');
    expect(maskPhone('6591234567')).toBe('+659•••••567');
  });
});

describe('Add sheet', () => {
  it('hides WhatsApp until Sambhal has a number', async () => {
    mockServer.status = status({ available: false, number: null, linked: false });
    useAddSheet.setState({ open: true });
    await render(<AddSheet />);
    await waitFor(() => expect(useForwarding.getState().status?.available).toBe(false));
    expect(screen.queryByText('Forward bills to Sambhal')).toBeNull();
  });

  it('records the consent and opens WhatsApp with the code; says when it is linked', async () => {
    mockServer.status = status({ linked: false, phone: null, linked_at: null });
    useAddSheet.setState({ open: true });
    await render(<AddSheet />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Connect' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Connect WhatsApp' }));
    await waitFor(() => expect(useAddSheet.getState().open).toBe(false));
    expect(mockServer.consents).toEqual([
      expect.objectContaining({ purpose: 'email_ingest', granted: true, user_id: USER }),
    ]);
    expect(Linking.openURL).toHaveBeenCalledWith('https://wa.me/918000000000?text=LINK%20K7X2Q9');
    expect(useForwarding.getState().linking).toBe(true);

    mockServer.status = status();
    await render(<ForwardingHost />);
    await waitFor(() =>
      expect(useToast.getState().toast?.message).toBe('WhatsApp linked · +91 98••• ••210'),
    );
    expect(useForwarding.getState().linking).toBe(false);
  });

  it('says so when offline', async () => {
    mockServer.online = false;
    useForwarding.setState({ status: status({ linked: false }) });
    useAddSheet.setState({ open: true });
    await render(<AddSheet />);
    await fireEvent.press(screen.getByRole('button', { name: 'Connect' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Connect WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Couldn't open WhatsApp/);
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});

describe('Email', () => {
  const off = { available: false, number: null, linked: false, phone: null, linked_at: null };
  it('is turned on in Settings, with the consent, and the address can be replaced', async () => {
    mockServer.status = status({ ...off, email: { available: true, address: null } });
    useSession.setState({
      session: { user: { id: USER, email: 'amit@example.com' } } as never,
      ready: true,
    });
    await render(<ForwardingSettingsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText('amit.k7x2q9@bills.example.com')).toBeOnTheScreen();
    expect(screen.getByText(/from amit@example.com/)).toBeOnTheScreen();
    expect(mockServer.consents).toEqual([
      expect.objectContaining({ purpose: 'email_ingest', granted: true }),
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Get a new address' }));
    mockServer.online = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Replace' }));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    mockServer.online = true;
    await fireEvent.press(screen.getByRole('button', { name: 'Replace' }));
    expect(await screen.findByText('amit.newone@bills.example.com')).toBeOnTheScreen();
  });

  it('shows on the Add sheet without WhatsApp', async () => {
    mockServer.status = status({ ...off, email: { available: true, address: null } });
    useAddSheet.setState({ open: true });
    await render(<AddSheet />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Turn on' }));
    expect(router.push).toHaveBeenCalledWith('/settings/forwarding');
    expect(screen.queryByText('WhatsApp')).toBeNull();
  });

  it('asks to forward again when the file is gone', async () => {
    jest.mocked(native.downloadBill).mockResolvedValue('gone');
    mockServer.bills = [bill({ channel: 'email' as never })];
    await render(<ForwardedScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/forward the email again/);
  });
});

describe('Forwarded bills', () => {
  it('reviews a message: the form starts from its words, and saving takes it off the list', async () => {
    mockServer.bills = [order];
    await render(<ForwardedScreen />);
    expect(await screen.findByText('Croma · ₹32,990')).toBeOnTheScreen();
    expect(screen.getByText('This month: 4 of 10 forwarded bills used (Free)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Review' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/capture/review'));

    const draft = useCapture.getState().draft!;
    await render(<ItemFormScreen draft={draft} />);
    expect(screen.getByText('Your message')).toBeOnTheScreen();
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('Croma');
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'LG Washing Machine');
    await pickToday();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    const [item] = listItems(mockDb, '2026-12-05');
    expect(item).toMatchObject({ source: 'whatsapp', notes: ORDER, price_paise: 3299000 });
    expect(documentsFor(mockDb, { kind: 'item', id: item!.id })).toHaveLength(0);
    await waitFor(() =>
      expect(mockServer.bills[0]).toMatchObject({ state: 'saved', item_id: item!.id }),
    );
    expect(useForwarding.getState().bills).toEqual([]);
  });

  it('fetches a file and keeps it with the item', async () => {
    jest.mocked(native.downloadBill).mockResolvedValue({
      uri: 'file:///cache/b1.pdf',
      mime: 'application/pdf',
      name: 'b1.pdf',
    });
    mockServer.bills = [bill({})];
    await render(<ForwardedScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Review' }));
    await waitFor(() => expect(useCapture.getState().draft).not.toBeNull());
    const draft = useCapture.getState().draft!;
    expect(draft).toMatchObject({ name: 'invoice_4471.pdf', source: 'whatsapp' });
    await render(<ItemFormScreen draft={draft} />);
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Mixer');
    await pickToday();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [item] = listItems(mockDb, '2026-12-05');
    expect(documentsFor(mockDb, { kind: 'item', id: item!.id })[0]?.source).toBe('whatsapp');
  });

  it('says when WhatsApp no longer has the file, and keeps the bill', async () => {
    jest.mocked(native.downloadBill).mockResolvedValue('gone');
    mockServer.bills = [bill({})];
    await render(<ForwardedScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/WhatsApp keeps it for 7 days/);
    expect(useForwarding.getState().bills).toHaveLength(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps a discard made offline until it can be sent', async () => {
    mockServer.bills = [bill({})];
    await syncForwarded();
    mockServer.online = false;
    markForwarded('b1', 'discarded');
    expect(useForwarding.getState().bills).toEqual([]);
    expect(await syncForwarded()).toBe(false);
    expect(mockServer.bills[0]?.state).toBe('new');
    mockServer.online = true;
    expect(await syncForwarded()).toBe(true);
    expect(mockServer.bills[0]?.state).toBe('discarded');
    expect(useForwarding.getState().marks).toEqual({});
  });

  it('is offered on Home while something waits', async () => {
    useForwarding.setState({ bills: [bill({}), order] });
    await render(<ToReviewCard />);
    await fireEvent.press(screen.getByRole('button', { name: '2 forwarded bills to review' }));
    expect(router.push).toHaveBeenCalledWith('/forwarded');
  });
});

describe('Settings', () => {
  it('shows the linked number and unlinks it', async () => {
    await render(<ForwardingSettingsScreen />);
    expect(await screen.findByText('+91 98••• ••210 · Linked 1 Dec 2026')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Unlink' }));
    await waitFor(() => expect(mockServer.unlinked).toBe(1));
    expect(await screen.findByRole('button', { name: 'Connect' })).toBeOnTheScreen();
  });
});
