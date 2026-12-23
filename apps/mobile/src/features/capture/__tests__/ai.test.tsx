import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { createItem, getItem, listItems } from '@/features/items/model';
import { loadConsents, saveConsent } from '@/features/settings/account';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { type BillReading, useAi } from '../ai';
import { addDocument } from '../documents';
import type { CaptureDraft } from '../draft';
import { sendBill } from '../native';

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
jest.mock('../native', () => ({
  ...jest.requireActual('../native'),
  keepFile: jest.fn((_u: string, name: string) => `file:///docs/bills/${name}`),
  sendBill: jest.fn(),
}));
let mockAvailable = true;
let mockLimit = 5;
jest.mock('@/lib/functions', () => ({
  functionRequest: async (path: string) => ({ url: `https://x/${path}`, headers: {} }),
  callFunction: async () => ({
    ok: true,
    json: async () => ({ available: mockAvailable, used: 2, limit: mockLimit }),
  }),
}));
jest.mock('@/features/settings/account', () => ({
  loadConsents: jest.fn(),
  saveConsent: jest.fn(async () => true),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const draft: CaptureDraft = {
  source: 'scan',
  fileUri: 'file:///cache/scan.pdf',
  mime: 'application/pdf',
  name: 'Scan.pdf',
  pages: 1,
  bytes: 10,
  sha: 'a'.repeat(64),
  previewUri: null,
  fields: { store: { value: 'CROMA RETAIL', confidence: 'low' } },
  text: null,
  read: 'read',
  duplicate: null,
};
const reading: BillReading = {
  store_name: { value: 'Croma', confidence: 0.97 },
  purchase_date: { value: '2026-11-28', confidence: 0.95 },
  total_paise: { value: 3399000, confidence: 0.9 },
  items: [
    {
      name: 'LG Washing Machine',
      brand: 'LG',
      model: 'FHM1408BDL',
      serial_no: null,
      price_paise: 3299000,
      confidence: 0.7,
    },
    {
      name: 'Stand',
      brand: null,
      model: null,
      serial_no: null,
      price_paise: 100000,
      confidence: 1,
    },
  ],
  warranty: [
    { months: 24, part_name: null, confidence: 0.9 },
    { months: 120, part_name: 'Motor', confidence: 0.9 },
  ],
};
const answer = (body: object, status = 200) =>
  jest.mocked(sendBill).mockResolvedValue({ status, body });
const ok = { outcome: 'ok', fields: reading, usage: { used: 3, limit: 5 } };

beforeEach(async () => {
  jest.clearAllMocks();
  mockAvailable = true;
  mockLimit = 5;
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
  useAi.setState({ status: null });
  jest.mocked(loadConsents).mockResolvedValue({ ai_processing: true });
  await act(async () => void (await i18n.changeLanguage('en')));
});

describe('AI reading', () => {
  it('fills the form, marks what it is unsure of, and saves the part warranty', async () => {
    answer(ok);
    await render(<ItemFormScreen draft={draft} />);
    expect(await screen.findByText(/AI filled this/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Item name')).toHaveDisplayValue('LG Washing Machine');
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('Croma');
    expect(screen.getByLabelText('Price (₹)')).toHaveDisplayValue('32,990');
    expect(screen.getAllByText('Please check').length).toBeGreaterThan(0);
    expect(screen.getByText('1 more thing on this bill')).toBeOnTheScreen();
    expect(screen.getByText('2 AI readings left this month')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Motor warranty, 10 years' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [item] = listItems(mockDb, '2026-12-05');
    expect(item).toMatchObject({ model: 'FHM1408BDL', purchase_date: '2026-11-28' });
    const ends = getItem(mockDb, item!.id, '2026-12-05')!.coverages.map((c) => [c.kind, c.ends_on]);
    expect(ends).toEqual([
      ['warranty', '2028-11-27'],
      ['part_warranty', '2036-11-27'],
    ]);
  });

  it('saves everything it read about the other things on the bill', async () => {
    const mixer = {
      name: 'Prestige Mixer',
      brand: 'Prestige',
      model: 'PM-750',
      serial_no: 'PX7512067',
      price_paise: 349900,
      confidence: 0.9,
    };
    answer({ ...ok, fields: { ...reading, items: [reading.items[0], mixer] } });
    await render(<ItemFormScreen draft={draft} />);
    await fireEvent.press(await screen.findByRole('checkbox', { name: /Prestige Mixer/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const saved = listItems(mockDb, '2026-12-05').find((i) => i.name === 'Prestige Mixer');
    expect(saved).toMatchObject({
      brand: 'Prestige',
      model: 'PM-750',
      serial_no: 'PX7512067',
      price_paise: 349900,
      store_name: 'Croma',
    });
  });

  it('never changes what the user typed while it was reading', async () => {
    let done: (v: { status: number; body: unknown }) => void = () => undefined;
    jest.mocked(sendBill).mockReturnValue(new Promise((r) => (done = r)));
    await render(<ItemFormScreen draft={draft} />);
    expect(await screen.findByText(/AI is reading/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Item name'), 'Our washing machine');
    await act(async () => done({ status: 200, body: ok }));
    expect(screen.getByLabelText('Item name')).toHaveDisplayValue('Our washing machine');
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('Croma');
  });

  it('on the free plan sends nothing, even with the consent on, and shows the plans', async () => {
    mockLimit = 0;
    await render(<ItemFormScreen draft={draft} />);
    expect(await screen.findByText('AI fills this in on a paid plan')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Read with AI' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'See plans' }));
    expect(router.push).toHaveBeenCalledWith('/plans');
    expect(sendBill).not.toHaveBeenCalled();
    // What the phone read is still there
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('CROMA RETAIL');
  });

  it('offers first, and sends nothing until the user agrees', async () => {
    jest.mocked(loadConsents).mockResolvedValue({});
    answer(ok);
    await render(<ItemFormScreen draft={draft} />);
    const button = await screen.findByRole('button', { name: 'Read with AI' });
    expect(sendBill).not.toHaveBeenCalled();
    await fireEvent.press(button);
    await waitFor(() => expect(sendBill).toHaveBeenCalled());
    expect(saveConsent).toHaveBeenCalledWith('ai_processing', true);
  });

  it('can be tried again, and says when the month is used up', async () => {
    answer({}, 500);
    await render(<ItemFormScreen draft={draft} />);
    const again = await screen.findByRole('button', { name: 'Try AI again' });
    expect(screen.getByLabelText('Store')).toHaveDisplayValue('CROMA RETAIL');
    answer({ outcome: 'quota', usage: { used: 5, limit: 5 } });
    await fireEvent.press(again);
    expect(await screen.findByText(/used up/)).toBeOnTheScreen();
  });

  it('improves a saved item from its bill, only when asked, and keeps what was saved', async () => {
    const id = createItem(mockDb, VAULT, { name: 'Our washing machine', category: 'appliance' });
    addDocument(mockDb, {
      vaultId: VAULT,
      itemId: id,
      sha: 'b'.repeat(64),
      mime: 'application/pdf',
      bytes: 10,
      pages: 1,
      source: 'upload',
      localUri: 'file:///docs/bills/b.pdf',
    });
    answer(ok);
    await render(<ItemFormScreen itemId={id} />);
    expect(await screen.findByText('Improve with AI')).toBeOnTheScreen();
    expect(sendBill).not.toHaveBeenCalled(); // though the consent is on
    await fireEvent.press(screen.getByRole('button', { name: 'Read with AI' }));
    expect(await screen.findByText(/AI filled this/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(getItem(mockDb, id, '2026-12-05')).toMatchObject({
      item: { name: 'Our washing machine', brand: 'LG', store_name: 'Croma', price_paise: 3299000 },
      coverages: [],
    });
  });

  it('is nowhere to be seen until the server has an AI', async () => {
    mockAvailable = false;
    await render(<ItemFormScreen draft={draft} />);
    await waitFor(() => expect(useAi.getState().status?.available).toBe(false));
    expect(screen.queryByText(/AI/)).toBeNull();
    expect(sendBill).not.toHaveBeenCalled();
  });
});
