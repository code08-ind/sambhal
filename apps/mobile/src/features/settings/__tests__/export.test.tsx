import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { documents, items } from '@/db/schema';
import type { Db } from '@/db/types';
import { addDocument } from '@/features/capture/documents';
import { createItem, setArchived } from '@/features/items/model';
import { bringHere } from '@/features/backup/engine';
import i18n from '@/lib/i18n';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { ExportScreen } from '../ExportScreen';
import { backupFiles } from '../exportBackup';
import { shareZip } from '../exportNative';

let mockDb: Db;
const mockGone = new Set<string>();
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn() }));
jest.mock('@/features/backup/engine', () => ({ bringHere: jest.fn(async () => false) }));
jest.mock('../exportNative', () => ({
  shareZip: jest.fn(async () => undefined),
  shareCsv: jest.fn(),
  sharePdfHtml: jest.fn(),
}));
jest.mock('@/features/capture/native', () => ({
  ...jest.requireActual('@/features/capture/native'),
  keptFile: () => null,
  fileExists: (uri: string) => !mockGone.has(uri),
}));

const VAULT = '22222222-2222-4222-8222-222222222222';
const add = (name: string) => createItem(mockDb, VAULT, { name, category: 'appliance' });
let n = 0;
const bill = (itemId: string, kind: 'invoice' | 'photo' = 'invoice') =>
  addDocument(mockDb, {
    vaultId: VAULT,
    itemId,
    kind,
    sha: String(++n).padStart(64, '0'),
    mime: 'application/pdf',
    bytes: 10,
    pages: 1,
    source: 'upload',
    localUri: `file:///bills/${n}.pdf`,
  });
const paths = (o = {}) =>
  backupFiles(mockDb, { includeArchived: false, ...o }, i18n.getFixedT('en')).map((f) => f.path);

beforeEach(async () => {
  jest.clearAllMocks();
  mockGone.clear();
  n = 0;
  mockDb = memoryDb();
  await act(async () => {
    await i18n.changeLanguage('en');
  });
});

it('gives every thing its own folder and every file its own name', () => {
  const [tv, tv2, old] = [add('TV: 55"'), add('TV 55'), add('Old fan')];
  bill(tv);
  bill(tv);
  bill(tv2);
  bill(old);
  setArchived(mockDb, old, true);
  expect(paths().sort()).toEqual([
    'TV 55 2/Invoice.pdf',
    'TV 55/Invoice 2.pdf',
    'TV 55/Invoice.pdf',
  ]);
  expect(paths({ includeArchived: true })).toContain('Old fan/Invoice.pdf');
  expect(paths({ withoutVault: VAULT })).toEqual([]);
});

it('leaves out what this phone can’t open', () => {
  const id = add('Will');
  const doc = bill(id);
  mockDb.update(documents).set({ locked: 1 }).where(eq(documents.id, doc)).run();
  mockDb.update(items).set({ locked: 1 }).where(eq(items.id, id)).run();
  expect(paths()).toEqual([]);
});

it('makes the ZIP, after asking the backup for what isn’t here, and says what is missing', async () => {
  const id = add('Fridge');
  bill(id);
  const away = bill(id, 'photo');
  mockGone.add('file:///bills/2.pdf');
  await render(<ExportScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: /Full backup/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Export' }));
  expect(bringHere).toHaveBeenCalledWith([away]);
  expect(shareZip).toHaveBeenCalledWith(
    expect.stringContaining('Fridge'),
    [{ path: 'Fridge/Invoice.pdf', uri: 'file:///bills/1.pdf' }],
    expect.stringContaining('Sambhal export'),
  );
  expect(useToast.getState().toast?.message).toBe('1 file is not on this phone and is left out');
});
