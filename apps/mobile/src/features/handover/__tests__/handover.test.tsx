import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useSession } from '@/auth/session';
import { vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { addDocument } from '@/features/capture/documents';
import { openFile } from '@/features/capture/native';
import * as native from '@/features/claims/native';
import { getItem, saveCoverage } from '@/features/items/model';
import { saveService } from '@/features/service/model';
import i18n from '@/lib/i18n';
import { saveRow } from '@/sync/local';
import { seedHome } from '@/test/designSeed';
import { memoryDb } from '@/test/memoryDb';
import { VAULT } from '@/test/renewalSeed';
import { HandoverScreen } from '../HandoverScreen';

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
jest.mock('@/features/claims/native', () => ({
  buildKitPdf: jest.fn(async () => ({ uri: 'file:///cache/handover.pdf', skipped: 0 })),
  sharePdf: jest.fn(async () => undefined),
  savePdf: jest.fn(async () => true),
}));
jest.mock('@/features/capture/native', () => ({
  keptFile: () => null,
  fileExists: () => true,
  openFile: jest.fn(),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const build = jest.mocked(native.buildKitPdf);
const press = (role: 'button' | 'switch' | 'checkbox', name: string | RegExp) =>
  fireEvent.press(screen.getByRole(role, { name }));
/** Shares, and returns the page and the files that went out */
async function shareNow() {
  build.mockClear();
  await press('button', 'Share PDF');
  const [html, files] = build.mock.calls[0]!;
  return { html, files };
}
let ids: ReturnType<typeof seedHome>;

beforeEach(async () => {
  jest.clearAllMocks();
  let n = 0;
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
  ids = seedHome(mockDb, () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  const washer = { id: ids.washer, vault_id: VAULT };
  saveCoverage(mockDb, washer, {
    kind: 'part_warranty',
    part_name: 'Motor',
    starts_on: '2026-11-28',
    ends_on: '2036-11-27',
  });
  saveCoverage(mockDb, washer, {
    kind: 'insurance',
    starts_on: '2026-11-28',
    ends_on: '2027-11-27',
  });
  saveRow(mockDb, 'items', { id: ids.washer, notes: 'PRIVATE item note' });
  saveService(mockDb, washer, {
    happened_on: '2026-12-04',
    summary: 'Drum <cleaned>',
    cost_paise: 45000,
    provider: 'LG Care',
    note: 'PRIVATE service note',
    under_warranty: false,
    document_id: null,
  });
  addDocument(mockDb, {
    vaultId: VAULT,
    itemId: ids.washer,
    sha: 'a'.repeat(64),
    mime: 'application/pdf',
    bytes: 10,
    pages: 1,
    source: 'upload',
    localUri: 'file:///bill.pdf',
  });
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('writes out the details, and nothing private', async () => {
  await render(<HandoverScreen itemId={ids.washer} />);
  expect(screen.getByText('1 year 11 months left')).toBeOnTheScreen();
  const { html, files } = await shareNow();
  for (const s of [
    'LG Washing Machine',
    'FHM1408BDL',
    '28 Nov 2026 · Croma',
    '₹32,990',
    '27 Nov 2028 (1 year 11 months left)',
    'Motor (part warranty)',
    'Drum &lt;cleaned&gt;',
    'LG Care',
    '₹450',
    'Name &amp; address hidden',
  ])
    expect(html).toContain(s);
  expect(html).not.toContain('PRIVATE');
  expect(html).not.toContain('Insurance');
  expect(files).toEqual([]);
});

it('hides every price, and can leave out service history', async () => {
  await render(<HandoverScreen itemId={ids.washer} />);
  await press('switch', 'Hide price paid');
  expect((await shareNow()).html).not.toContain('₹');
  await press('switch', 'Include service history');
  expect((await shareNow()).html).not.toContain('Drum');
});

it('attaches only ticked files, and none while anything is hidden', async () => {
  await render(<HandoverScreen itemId={ids.washer} />);
  expect(screen.queryByRole('checkbox')).toBeNull();
  await press('switch', 'Hide my name and address');
  expect(screen.getByText(/Open each one and check/)).toBeOnTheScreen();
  expect((await shareNow()).files).toEqual([]);
  await press('checkbox', /^Invoice/);
  expect((await shareNow()).files).toEqual([{ uri: 'file:///bill.pdf', mime: 'application/pdf' }]);
  await press('switch', 'Hide price paid'); // the bill shows the price
  expect((await shareNow()).files).toEqual([]);
});

it('offers to mark it sold once shared, and says when the PDF failed', async () => {
  await render(<HandoverScreen itemId={ids.washer} />);
  build.mockRejectedValueOnce(new Error('no space'));
  await press('button', 'Share PDF');
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't make the PDF. Try again.");
  expect(screen.queryByText('Sold it?')).toBeNull();
  await press('button', 'Share PDF');
  await press('button', 'Mark as sold');
  expect(getItem(mockDb, ids.washer, '2026-12-05')?.item.status).toBe('sold');
  expect(router.replace).toHaveBeenCalled();
});

it('shows the real PDF, and saves it where the person says', async () => {
  await render(<HandoverScreen itemId={ids.washer} />);
  await press('button', 'See the PDF');
  expect(openFile).toHaveBeenCalledWith('file:///cache/handover.pdf');
  expect(screen.queryByText('Sold it?')).toBeNull(); // only looked at

  jest.mocked(native.savePdf).mockResolvedValueOnce(false); // closed without saving
  await press('button', 'Download');
  expect(native.savePdf).toHaveBeenCalledWith(
    'file:///cache/handover.pdf',
    'Handover LG Washing Machine',
  );
  expect(screen.queryByText('Sold it?')).toBeNull();
  await press('button', 'Download');
  expect(screen.getByText('Sold it?')).toBeOnTheScreen();
  expect(native.sharePdf).not.toHaveBeenCalled();
});

it('says when the warranty has ended, in Hindi too', async () => {
  await act(async () => {
    await i18n.changeLanguage('hi');
  });
  await render(<HandoverScreen itemId={ids.ac} />);
  expect(screen.getByText('ख़त्म')).toBeOnTheScreen();
  await press('button', 'PDF शेयर करें');
  expect(build.mock.calls[0]![0]).toContain('(ख़त्म)');
});
