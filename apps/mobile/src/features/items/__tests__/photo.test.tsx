import { fireEvent, render, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { pickToday } from '@/test/pickToday';
import { documents, items, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import * as native from '@/features/capture/native';
import { DocumentsSection } from '@/features/capture/DocumentsSection';
import { documentsFor } from '@/features/capture/documents';
import { useSession } from '@/auth/session';
import { memoryDb } from '@/test/memoryDb';
import { ItemDetailScreen } from '../ItemDetailScreen';
import { ItemFormScreen } from '../ItemFormScreen';
import { createItem, deleteItem, getItem, listItems } from '../model';
import { type NewPhoto, photoUri, removeItemPhoto, saveItemPhoto } from '../photo';

let mockDb: Db;
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/sync/runner', () => ({ useSyncRunner: jest.fn(), syncNow: jest.fn() }));
jest.mock('@/features/capture/native', () => ({
  ...jest.requireActual('@/features/capture/native'),
  pickPhoto: jest.fn(),
  fileInfo: jest.fn(() => ({ bytes: 5000, data: new Uint8Array() })),
  sha256: jest.fn(async () => 'c'.repeat(64)),
  keepFile: jest.fn((_u: string, name: string) => `file:///docs/bills/${name}`),
  keptFile: jest.fn(() => null),
  deleteKept: jest.fn(),
  fileExists: jest.fn(() => true),
}));
const m = jest.mocked(native);

const USER = '11111111-1111-4111-8111-111111111111';
const VAULT = '22222222-2222-4222-8222-222222222222';
const TODAY = '2026-12-05';
const photo = (letter: string): NewPhoto => ({
  uri: `file:///cache/${letter}.jpg`,
  mime: 'image/jpeg',
  sha: letter.repeat(64),
  bytes: 5000,
});
const item = (id: string) => mockDb.select().from(items).where(eq(items.id, id)).get()!;
const add = (name: string) => createItem(mockDb, VAULT, { name, category: 'appliance' });
const photosOf = (id: string) =>
  documentsFor(mockDb, { kind: 'item', id }).filter((d) => d.kind === 'photo');

beforeEach(() => {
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
});

describe('an item’s photo', () => {
  it('is kept as a document, and changing it deletes the old one', () => {
    const id = add('Fridge');
    saveItemPhoto(mockDb, item(id), photo('a'));
    const first = item(id).cover_document_id;
    expect(photosOf(id)).toMatchObject([{ id: first, mime_type: 'image/jpeg', bytes: 5000 }]);
    expect(photoUri(mockDb, first)).toBe(`file:///docs/bills/${first}.jpg`);

    saveItemPhoto(mockDb, item(id), photo('b'));
    expect(photosOf(id)).toHaveLength(1);
    expect(item(id).cover_document_id).not.toBe(first);
    expect(m.deleteKept).toHaveBeenCalledWith(`${first}.jpg`);

    removeItemPhoto(mockDb, item(id));
    expect(photosOf(id)).toHaveLength(0);
    expect(item(id).cover_document_id).toBeNull();
  });

  it('is stored once when two things use the same picture', () => {
    const [one, two] = [add('Fan 1'), add('Fan 2')];
    saveItemPhoto(mockDb, item(one), photo('a'));
    saveItemPhoto(mockDb, item(two), photo('a'));
    expect(mockDb.select().from(documents).all()).toHaveLength(1);
    expect(item(two).cover_document_id).toBe(item(one).cover_document_id);
    removeItemPhoto(mockDb, item(two)); // the other thing keeps it
    expect(photoUri(mockDb, item(one).cover_document_id)).not.toBeNull();
    expect(item(two).cover_document_id).toBeNull();
  });

  it.each(['removed', 'changed', 'deleted'])(
    'stays with the other thing when the first one’s is %s',
    (how) => {
      const [one, two] = [add('Fan 1'), add('Fan 2')];
      saveItemPhoto(mockDb, item(one), photo('a'));
      saveItemPhoto(mockDb, item(two), photo('a'));
      if (how === 'removed') removeItemPhoto(mockDb, item(one));
      else if (how === 'changed') saveItemPhoto(mockDb, item(one), photo('b'));
      else deleteItem(mockDb, one);
      const shared = item(two).cover_document_id;
      expect(photoUri(mockDb, shared)).not.toBeNull();
      expect(photosOf(two)).toMatchObject([{ id: shared }]);
      expect(m.deleteKept).not.toHaveBeenCalled();
      if (how === 'removed') expect(item(one).cover_document_id).toBeNull();
      removeItemPhoto(mockDb, item(two)); // the last one takes the file with it
      expect(photosOf(two)).toHaveLength(0);
    },
  );

  it('is taken on Add item and saved with it', async () => {
    m.pickPhoto.mockResolvedValue({ uri: 'file:///x.jpg', mime: 'image/jpeg', name: 'photo.jpg' });
    await render(<ItemFormScreen />);
    await fireEvent.changeText(screen.getByLabelText('What is it?'), 'Havells Room Heater');
    await pickToday();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Add photo' })[0]!);
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
    expect(m.pickPhoto).toHaveBeenCalledWith('camera');
    expect(screen.getAllByRole('button', { name: 'Change photo' }).length).toBeGreaterThan(0);
    expect(mockDb.select().from(documents).all()).toHaveLength(0); // nothing until Save
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    const saved = listItems(mockDb, TODAY)[0]!;
    expect(photosOf(saved.id)).toMatchObject([{ id: saved.cover_document_id }]);
  });

  it('says so when the camera isn’t allowed', async () => {
    m.pickPhoto.mockRejectedValue(new Error('Camera not allowed'));
    const id = add('Fridge');
    await render(<ItemDetailScreen id={id} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add photo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Take a photo' }));
    expect(screen.getByText(/Couldn't get the photo/)).toBeTruthy();
    expect(getItem(mockDb, id, TODAY)!.item.cover_document_id).toBeNull();
  });

  it('is removed on Edit item only when saved', async () => {
    const id = add('Fridge');
    saveItemPhoto(mockDb, item(id), photo('a'));
    await render(<ItemFormScreen itemId={id} />);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Change photo' })[0]!);
    await fireEvent.press(screen.getByRole('button', { name: 'Remove photo' }));
    expect(photosOf(id)).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(photosOf(id)).toHaveLength(0);
  });
});

describe('a file under Documents', () => {
  it('can be given its right name, or deleted', async () => {
    const id = add('Fridge');
    saveItemPhoto(mockDb, item(id), photo('a'));
    await render(<DocumentsSection owner={{ kind: 'item', id, name: 'Fridge' }} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Change or delete Photo · JPEG' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Warranty card' }));
    expect(documentsFor(mockDb, { kind: 'item', id })[0]!.kind).toBe('warranty_card');

    await fireEvent.press(
      screen.getByRole('button', { name: 'Change or delete Warranty card · JPEG' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete this file' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    expect(documentsFor(mockDb, { kind: 'item', id })).toHaveLength(0);
    expect(item(id).cover_document_id).toBeNull(); // it was the photo too
  });

  it('can’t be changed by a family viewer', async () => {
    const id = add('Fridge');
    saveItemPhoto(mockDb, item(id), photo('a'));
    await render(<DocumentsSection owner={{ kind: 'item', id, name: 'Fridge' }} readOnly />);
    expect(screen.queryByRole('button', { name: /Change or delete/ })).toBeNull();
  });
});
