import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { pickToday } from '@/test/pickToday';
import { useSession } from '@/auth/session';
import { documents, outbox, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { useAddSheet } from '@/features/capture/actions';
import type { CaptureDraft } from '@/features/capture/draft';
import { createItem, deleteItem, listItems, saveCoverage } from '@/features/items/model';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';
import { useWarrantyDefaults } from '@/features/items/warrantyDefaults';
import { buildCsv } from '@/features/settings/exportData';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { coverageOn, saveService, serviceFor, totalSpent } from '../model';
import { ServiceFormScreen } from '../ServiceFormScreen';
import { ServiceHistoryScreen } from '../ServiceHistoryScreen';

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
jest.mock('@/features/capture/native', () => ({
  keepFile: (_: string, name: string) => `file:///kept/${name}`,
  keptFile: () => null,
  fileExists: () => true,
  openFile: jest.fn(),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
let washer: string;
const record = (over = {}) => ({
  happened_on: '2026-12-04',
  summary: 'Motor replaced',
  cost_paise: 0,
  provider: 'LG Authorised Service Centre',
  note: '',
  under_warranty: true,
  document_id: null,
  ...over,
});
const item = () => ({ id: washer, vault_id: VAULT });

beforeEach(async () => {
  jest.clearAllMocks();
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
  useWarrantyDefaults.setState({ rows: [] });
  washer = createItem(mockDb, VAULT, { name: 'LG Washing Machine', category: 'appliance' });
  saveCoverage(mockDb, item(), {
    kind: 'warranty',
    starts_on: '2026-11-28',
    ends_on: '2028-11-27',
  });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

describe('Service history', () => {
  it('lists records newest first, with the total', async () => {
    saveService(mockDb, item(), record());
    saveService(
      mockDb,
      item(),
      record({
        happened_on: '2026-12-05',
        summary: 'Drum cleaned',
        cost_paise: 49950,
        under_warranty: false,
      }),
    );
    saveService(
      mockDb,
      item(),
      record({ happened_on: '2026-12-01', summary: 'Checked', cost_paise: null }),
    );
    expect(serviceFor(mockDb, washer).map((r) => r.summary)).toEqual([
      'Drum cleaned',
      'Motor replaced',
      'Checked',
    ]);
    expect(totalSpent(serviceFor(mockDb, washer))).toBe(49950);
    await render(<ServiceHistoryScreen itemId={washer} />);
    expect(
      screen.getByRole('button', {
        name: '4 Dec 2026, Motor replaced, ₹0, LG Authorised Service Centre, Under warranty',
      }),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('₹499.50')).toHaveLength(2); // the record and the total
  });

  it('checks the form, then saves with the receipt as one of the item’s documents', async () => {
    await render(<ServiceFormScreen itemId={washer} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter what was done');
    await fireEvent.changeText(screen.getByLabelText('What was done'), ' Motor replaced ');
    await fireEvent.changeText(screen.getByLabelText('Cost (₹)'), '1,200');
    expect(screen.getByText('Warranty until 27 Nov 2028')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Under warranty' }));

    await fireEvent.press(screen.getByRole('button', { name: 'Attach photo or receipt' }));
    const file: CaptureDraft = {
      source: 'upload',
      fileUri: 'file:///job.pdf',
      mime: 'application/pdf',
      name: 'job sheet.pdf',
      pages: 1,
      bytes: 10,
      sha: 'a'.repeat(64),
      previewUri: null,
      fields: {},
      text: null,
      read: 'skipped',
      duplicate: null,
    };
    await act(async () => useAddSheet.getState().onDraft?.(file));
    expect(screen.getByText('job sheet.pdf attached')).toBeOnTheScreen();
    expect(mockDb.select().from(documents).all()).toHaveLength(0); // not until Save

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const [doc] = mockDb.select().from(documents).all();
    expect(doc).toMatchObject({ item_id: washer, kind: 'other' });
    expect(serviceFor(mockDb, washer)).toMatchObject([
      {
        summary: 'Motor replaced',
        cost_paise: 120000,
        happened_on: '2026-12-05',
        under_warranty: true,
        document_id: doc?.id,
      },
    ]);
    // The server needs the document before the record that points at it
    const order = mockDb
      .select()
      .from(outbox)
      .all()
      .map((o) => o.table_name);
    expect(order.indexOf('documents')).toBeLessThan(order.indexOf('service_events'));
    expect(router.back).toHaveBeenCalled();
  });

  it('edits and deletes a record', async () => {
    const id = saveService(mockDb, item(), record());
    await render(<ServiceFormScreen itemId={washer} recordId={id} />);
    expect(screen.getByLabelText('Cost (₹)')).toHaveDisplayValue('0');
    await fireEvent.changeText(screen.getByLabelText('Note'), 'No charge');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(serviceFor(mockDb, washer)).toMatchObject([{ id, note: 'No charge', cost_paise: 0 }]);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete record' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(serviceFor(mockDb, washer)).toHaveLength(0);
  });

  it('knows which warranty was running', () => {
    const c = (kind: string, starts_on: string, ends_on: string) =>
      ({ kind, starts_on, ends_on }) as never;
    const list = [
      c('return_window', '2026-01-01', '2026-01-10'),
      c('warranty', '2026-01-01', '2026-12-31'),
    ];
    expect(coverageOn(list, '2026-01-05')).toMatchObject({ kind: 'warranty' });
    expect(coverageOn(list, '2027-01-01')).toBeNull();
  });

  it('is in the export, and goes with its item', () => {
    saveService(mockDb, item(), record());
    expect(buildCsv(mockDb, '2026-12-05', { includeArchived: false })).toContain(
      'service,LG Washing Machine: Motor replaced,appliance,,,,,2026-12-04,0.00,,under_warranty',
    );
    deleteItem(mockDb, washer);
    expect(serviceFor(mockDb, washer)).toHaveLength(0);
  });
});

describe('Suggested warranty', () => {
  it('is offered, and only filled in when pressed', async () => {
    useWarrantyDefaults.setState({
      rows: [
        { category: 'appliance', brand: null, part_name: null, months: 12 },
        { category: 'appliance', brand: 'Voltas', part_name: null, months: 18 },
      ],
    });
    await render(<ItemFormScreen />);
    expect(screen.queryByText(/often/)).toBeNull(); // not known what it is yet
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Samsung fridge');
    expect(screen.getByText(/Samsung often gives 1 year/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Haier fridge');
    expect(screen.getByText(/often come with 1 year/)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '1 year' })).not.toBeChecked();
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Voltas AC');
    await pickToday();
    await fireEvent.press(screen.getByRole('button', { name: 'Use 18 months' }));
    expect(screen.queryByText(/often/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const saved = listItems(mockDb, '2026-12-05').find((i) => i.name === 'Voltas AC');
    expect(saved?.lead?.ends_on).toBe('2028-06-04');
  });
});
