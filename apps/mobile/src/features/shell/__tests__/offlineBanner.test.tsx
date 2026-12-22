import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { dataChanged } from '@/data/changes';
import { outbox } from '@/db/schema';
import { syncNow } from '@/sync/runner';
import { saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';
import { OfflineBanner } from '../OfflineBanner';

let mockDb = memoryDb();
jest.mock('@/db/client', () => ({
  get db() {
    return mockDb;
  },
}));
jest.mock('@/sync/runner', () => ({ syncNow: jest.fn() }));

it('says so when a change has waited over a day, and tries again on a tap', async () => {
  mockDb = memoryDb();
  await render(<OfflineBanner />);
  expect(screen.queryByRole('button')).toBeNull();
  saveRow(mockDb, 'items', {
    id: 'a',
    vault_id: 'v',
    name: 'Fan',
    category: 'other',
    source: 'manual',
  });
  await act(() => dataChanged());
  expect(screen.queryByRole('button')).toBeNull(); // just added: nothing to worry about
  mockDb.update(outbox).set({ created_at: '2026-01-01T00:00:00.000Z' }).run();
  await act(() => dataChanged());
  await fireEvent.press(
    screen.getByRole('button', { name: "1 change isn't backed up yet. Tap to try now." }),
  );
  expect(syncNow).toHaveBeenCalled();
});
