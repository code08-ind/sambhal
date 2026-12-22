// File backup on the phone: what goes up, what comes down, and what the screens say about it.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { getNetworkStateAsync, NetworkStateType } from 'expo-network';
import { router } from 'expo-router';
import { wipePhone } from '@/auth/account';
import { useSession } from '@/auth/session';
import { documents, items, local_files, outbox, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { DocumentsSection } from '@/features/capture/DocumentsSection';
import * as native from '@/features/capture/native';
import { callFunction } from '@/lib/functions';
import { sealFile } from '@/features/private/crypto';
import { usePrivateKey } from '@/features/private/key';
import { memoryDb } from '@/test/memoryDb';
import { useToast } from '@/ui';
import { BackupHost } from '../BackupHost';
import { LargestFilesScreen } from '../LargestFilesScreen';
import { bringHere, retryUpload, runBackup } from '../engine';
import { deleteFile, formatBytes, listFiles, notLockedYet } from '../model';
import { useBackup } from '../store';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
let mockPath = '/home';
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), canGoBack: () => true },
  usePathname: () => mockPath,
}));
jest.mock('expo-network', () => ({
  ...jest.requireActual('expo-network'),
  getNetworkStateAsync: jest.fn(),
  useNetworkState: () => ({ type: 'WIFI', isConnected: true }),
}));
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {} } }));
jest.mock('@/lib/functions', () => ({ callFunction: jest.fn() }));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn(async () => undefined) }));
const mockKept = new Set<string>();
jest.mock('@/features/capture/native', () => ({
  ...jest.requireActual('@/features/capture/native'),
  keptFile: (name: string) => (mockKept.has(name) ? `file:///bills/${name}` : null),
  fileExists: (uri: string) => mockKept.has(uri.split('/').pop()!),
  keepFile: (_uri: string, name: string) => {
    mockKept.add(name);
    return `file:///bills/${name}`;
  },
  deleteKept: (name: string) => void mockKept.delete(name),
  putFile: jest.fn(),
  fetchFile: jest.fn(),
  readBytes: jest.fn(),
  writeCache: jest.fn(),
  sha256: jest.fn(),
  openFile: jest.fn(),
}));

const ME = '11111111-1111-4111-8111-111111111111';
const call = jest.mocked(callFunction);
const put = jest.mocked(native.putFile);
const get = jest.mocked(native.fetchFile);
const read = jest.mocked(native.readBytes);
const write = jest.mocked(native.writeCache);
const sha = jest.mocked(native.sha256);
const network = jest.mocked(getNetworkStateAsync);

const stamp = { created_at: new Date().toISOString(), updated_at: 'x', server_seq: 1 };
/** A bill; `here`: its file is on this phone */
function bill(id: string, here: boolean, extra: Partial<typeof documents.$inferInsert> = {}) {
  mockDb
    .insert(documents)
    .values({
      id,
      vault_id: 'v',
      item_id: 'i',
      file_key: `v/v/d/${id}.pdf`,
      mime_type: 'application/pdf',
      bytes: 1000,
      sha256: `sum-${id}`,
      source: 'scan',
      ...stamp,
      ...extra,
    })
    .run();
  if (here) mockKept.add(`${id}.pdf`);
}
const stateOf = (id: string) =>
  mockDb.select().from(documents).where(eq(documents.id, id)).get()?.upload_state;

/** The server: what each call answers, by path. A function sees the body. */
type Answer = unknown | ((body: never) => unknown);
let server: Record<string, Answer>;
const paths = () => call.mock.calls.map(([p, m]) => `${m ?? 'GET'} ${p}`);
const ok = { outcome: 'ok', upload_url: 'https://up', headers: { a: 'b' } };

beforeEach(() => {
  jest.clearAllMocks();
  mockDb = memoryDb();
  mockKept.clear();
  mockDb
    .insert(vaults)
    .values({ id: 'v', kind: 'personal', name: 'Me', owner_id: ME, ...stamp })
    .run();
  mockDb
    .insert(items)
    .values({ id: 'i', vault_id: 'v', name: 'LG TV', ...stamp })
    .run();
  useSession.setState({ session: { user: { id: ME } } as never, ready: true });
  useBackup.getState().clear();
  useBackup.setState({ wifiOnly: true, keepAll: false, welcomedFor: ME });
  network.mockResolvedValue({ type: NetworkStateType.WIFI });
  put.mockResolvedValue(200);
  get.mockImplementation(async (url) => ({ uri: `file:///cache/${url}` }));
  sha.mockImplementation(async (uri) => `sum-${uri.split('/').pop()}`);
  server = {
    'GET files-upload-url': { available: true, used: 5, limit: 1000 },
    'POST files-upload-url': ok,
    'POST files-complete': { uploaded: true },
    'POST files-download-url': (b: { document_ids: string[] }) => ({
      files: b.document_ids.map((id) => ({ document_id: id, url: id, sha256: `sum-${id}` })),
    }),
  };
  call.mockImplementation(async (path, method = 'GET', body) => {
    const a = server[`${method} ${path}`];
    const answer = typeof a === 'function' ? (a as (b: unknown) => unknown)(body) : a;
    return answer === null ? null : Response.json(answer);
  });
});

describe('going up', () => {
  it('sends a bill, asks whether it arrived, and only then calls it backed up', async () => {
    bill('a', true);
    await runBackup();
    expect(put).toHaveBeenCalledWith(
      'https://up',
      { a: 'b' },
      'file:///bills/a.pdf',
      expect.anything(),
    );
    expect(stateOf('a')).toBe('uploaded');
    expect(mockDb.select().from(outbox).all()).toEqual([]); // not an edit of the user's
    expect(useBackup.getState()).toMatchObject({ running: false, progress: {} });
  });

  it('does nothing, and says nothing, while the server has no storage', async () => {
    bill('a', true);
    server['GET files-upload-url'] = { available: false };
    await runBackup();
    expect(paths()).toEqual(['GET files-upload-url']);
    mockDb.update(documents).set({ upload_state: 'pending' }).run();
    await render(<DocumentsSection owner={{ kind: 'item', id: 'i', name: 'LG TV' }} />);
    expect(screen.getByRole('button', { name: 'Invoice · PDF · 1 page' })).toBeOnTheScreen();
  });

  it('waits for Wi-Fi, unless told to go ahead', async () => {
    bill('a', true);
    network.mockResolvedValue({ type: NetworkStateType.CELLULAR });
    await runBackup();
    expect(put).not.toHaveBeenCalled();
    await runBackup(true);
    expect(stateOf('a')).toBe('uploaded');
  });

  it('leaves alone what the server doesn’t know yet and what is on another phone', async () => {
    bill('new', true, { server_seq: 0 });
    bill('other', false);
    await runBackup(true);
    expect(put).not.toHaveBeenCalled();
  });

  it('offline: stops, and doesn’t count it against the bill', async () => {
    bill('a', true);
    put.mockResolvedValue(null);
    await runBackup();
    expect(mockDb.select().from(local_files).all()).toEqual([]);
    expect(stateOf('a')).toBe('pending');
  });

  it('after three failures says so, and "Try again" does', async () => {
    bill('a', true);
    put.mockResolvedValue(400);
    for (let n = 0; n < 5; n++) await runBackup();
    expect(put).toHaveBeenCalledTimes(3);
    await render(<DocumentsSection owner={{ kind: 'item', id: 'i', name: 'LG TV' }} />);
    expect(screen.getByText("Couldn't back up")).toBeOnTheScreen();
    put.mockResolvedValue(200);
    await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
    expect(stateOf('a')).toBe('uploaded');
  });

  it('storage full: tells the owner once, and still sends a smaller bill', async () => {
    bill('small', true, { bytes: 10 });
    bill('big', true, { bytes: 5000 });
    bill('bigger', true, { bytes: 9000 });
    server['POST files-upload-url'] = (b: { document_id: string }) =>
      b.document_id === 'small' ? ok : { outcome: 'storage_full', mine: true };
    await runBackup();
    expect(stateOf('small')).toBe('uploaded');
    expect(useBackup.getState()).toMatchObject({ full: { mine: true }, fullSheet: true });
    useBackup.setState({ fullSheet: false });
    await runBackup();
    expect(useBackup.getState().fullSheet).toBe(false);
  });

  it('stops when someone else signs in meanwhile', async () => {
    bill('a', true);
    put.mockImplementation(async () => {
      useSession.setState({ session: { user: { id: 'someone else' } } as never });
      return 200;
    });
    await runBackup();
    expect(stateOf('a')).toBe('pending');
    expect(paths()).not.toContain('POST files-complete');
  });

  it('asks the server only now and then when there is nothing to do', async () => {
    bill('a', true);
    await runBackup();
    call.mockClear();
    await runBackup();
    await runBackup();
    expect(call).not.toHaveBeenCalled();
  });
});

describe('coming down', () => {
  const uploaded = { upload_state: 'uploaded' as const };

  it('brings the last year’s bills, and all of them if asked to', async () => {
    bill('new', false, uploaded);
    bill('old', false, { ...uploaded, created_at: '2020-01-01T00:00:00Z' });
    await runBackup();
    expect([...mockKept]).toEqual(['new.pdf']);
    useBackup.setState({ keepAll: true });
    await runBackup();
    expect([...mockKept].sort()).toEqual(['new.pdf', 'old.pdf']);
  });

  it('opens the "Bringing back" screen once, on a phone new to the account', async () => {
    useBackup.setState({ welcomedFor: null });
    bill('a', false, uploaded);
    await runBackup();
    expect(useBackup.getState()).toMatchObject({ restoring: true, welcomedFor: ME });
  });

  it.each([
    ['/home', 1],
    ['/items/new', 0], // not over something already started
  ])('opens it on %s: %i', async (path, times) => {
    mockPath = path;
    useBackup.setState({ restoring: true });
    await render(<BackupHost />);
    expect(router.push).toHaveBeenCalledTimes(times);
    expect(useBackup.getState().restoring).toBe(false);
  });

  it('a file missing from the storage doesn’t hold up the others', async () => {
    bill('hole', false, uploaded);
    bill('b', false, uploaded);
    get.mockImplementation(async (url) =>
      url === 'hole' ? 'gone' : { uri: `file:///cache/${url}` },
    );
    await runBackup();
    expect([...mockKept]).toEqual(['b.pdf']);
  });

  it('does not keep a file that came damaged', async () => {
    bill('a', false, uploaded);
    sha.mockResolvedValue('something else');
    expect(await bringHere(['a'])).toBe(false);
    expect(mockKept.size).toBe(0);
  });

  it('fetches a bill when it is tapped, and opens it', async () => {
    bill('old', false, { ...uploaded, created_at: '2020-01-01T00:00:00Z' });
    useBackup.setState({ status: { available: true } });
    await render(<DocumentsSection owner={{ kind: 'item', id: 'i', name: 'LG TV' }} />);
    await act(
      async () =>
        void fireEvent.press(screen.getByRole('button', { name: /On backup, tap to open$/ })),
    );
    expect(native.openFile).toHaveBeenCalledWith('file:///bills/old.pdf');
  });
});

describe('bills of a private thing', () => {
  const key = new Uint8Array(32).fill(7);
  const locked = {
    sealed: 'v1.x',
    kept_private: 1,
    cipher_sha256: 'c',
    file_key: 'v/v/d/a-0123456789ab.pdf',
  };
  beforeEach(() => {
    mockDb.update(items).set({ sealed: 'v1.x', kept_private: 1 }).run();
    usePrivateKey.setState({ key, userId: ME });
    network.mockResolvedValue({ type: NetworkStateType.CELLULAR }); // and only on Wi-Fi
  });
  afterEach(() => usePrivateKey.setState({ key: null }));

  it('the locked file goes up at once on any connection, encrypted; others wait for Wi-Fi', async () => {
    bill('a', true, locked);
    mockDb
      .insert(items)
      .values({ id: 'other', vault_id: 'v', name: 'Fan', ...stamp })
      .run();
    bill('open', true, { item_id: 'other' });
    read.mockResolvedValue(new Uint8Array([1, 2, 3]));
    write.mockReturnValue('file:///cache/a.sealed');
    expect(notLockedYet(listFiles(mockDb))).toBe(1);
    await runBackup();
    expect(put.mock.calls.map((c) => c[2])).toEqual(['file:///cache/a.sealed']);
    expect(write.mock.calls[0]![1]).toEqual(sealFile(key, new Uint8Array([1, 2, 3])));
    expect(stateOf('a')).toBe('uploaded');
    expect(notLockedYet(listFiles(mockDb))).toBe(0);
  });

  it('one added on another phone, and not here, is fetched to be locked, however old', async () => {
    bill('late', false, { upload_state: 'uploaded', created_at: '2020-01-01T00:00:00Z' });
    expect(notLockedYet(listFiles(mockDb))).toBe(1);
    await runBackup();
    expect([...mockKept]).toEqual(['late.pdf']);
    expect(notLockedYet(listFiles(mockDb))).toBe(1); // until its row and file are locked
    // And it never goes up as it is
    mockDb.update(documents).set({ upload_state: 'pending' }).run();
    network.mockResolvedValue({ type: NetworkStateType.WIFI });
    await runBackup(true);
    expect(put).not.toHaveBeenCalled();
  });

  it('one that turns private while the server is asked does not go up as it is', async () => {
    mockDb.update(items).set({ sealed: null, kept_private: 0 }).run();
    network.mockResolvedValue({ type: NetworkStateType.WIFI });
    bill('a', true);
    server['POST files-upload-url'] = () => {
      mockDb.update(items).set({ sealed: 'pending', kept_private: 1 }).run();
      return ok;
    };
    await runBackup();
    expect(put).not.toHaveBeenCalled();
  });

  it('its photo can be deleted on a phone without the key', () => {
    bill('photo', true, locked);
    mockDb.update(items).set({ locked: 1, cover_document_id: 'photo' }).run();
    deleteFile(mockDb, listFiles(mockDb)[0]!);
    expect(listFiles(mockDb)).toEqual([]);
    expect(mockDb.select().from(outbox).all()).toMatchObject([{ op: 'delete', row_id: 'photo' }]);
  });

  it('one that does not open is said once, and not fetched again and again', async () => {
    network.mockResolvedValue({ type: NetworkStateType.WIFI });
    bill('broken', false, { ...locked, upload_state: 'uploaded' });
    read.mockResolvedValue(new Uint8Array(40));
    await runBackup();
    await runBackup(true);
    expect(get).toHaveBeenCalledTimes(1);
    expect(mockKept.size).toBe(0);
    expect(useToast.getState().toast?.message).toMatch(/couldn't be opened here/);
  });
});

it('deletes a large bill after asking, and keeps its thing', async () => {
  bill('a', true, { upload_state: 'uploaded', bytes: 3 * 1024 ** 2 });
  bill('b', true, { upload_state: 'uploaded', bytes: 2 * 1024 ** 2 });
  await render(<LargestFilesScreen />);
  const rows = screen.getAllByRole('button', { name: /^Invoice · LG TV, / });
  expect(rows.map((r) => r.props.accessibilityLabel)).toEqual([
    'Invoice · LG TV, 3 MB',
    'Invoice · LG TV, 2 MB',
  ]);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Delete Invoice · LG TV' })[0]!);
  expect(listFiles(mockDb)).toHaveLength(2);
  await act(async () => void fireEvent.press(screen.getByRole('button', { name: 'Delete' })));
  expect(listFiles(mockDb).map((f) => f.doc.id)).toEqual(['b']);
  expect(mockKept.has('a.pdf')).toBe(false);
  expect(mockDb.select().from(outbox).get()).toMatchObject({ op: 'delete', row_id: 'a' });
  expect(mockDb.select().from(items).get()?.deleted_at).toBeNull();
});

it('signing out removes backed-up bills from the phone and keeps the only copies', async () => {
  bill('safe', true, { upload_state: 'uploaded' });
  bill('only', true);
  await wipePhone(mockDb);
  expect([...mockKept]).toEqual(['only.pdf']);
  expect(useBackup.getState().status).toBeNull();
});

it('a retried bill that is gone is ignored', async () => {
  await expect(retryUpload('nothing')).resolves.toBeUndefined();
});

it('writes sizes as people read them', () => {
  expect(
    [0, 300, 640 * 1024, 212 * 1024 ** 2, 1024 ** 3, 1.44 * 1024 ** 3].map(formatBytes),
  ).toEqual(['0 KB', '1 KB', '640 KB', '212 MB', '1 GB', '1.4 GB']);
});
