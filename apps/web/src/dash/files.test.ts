import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { site } from '@/site';
import { fileProblem, filesOn, sendBill } from './files';

const ITEM = { id: 'item', vault_id: 'vault' };
const pdf = new File(['abc'], 'bill.pdf', { type: 'application/pdf' });

/** The server: what it answers to each call, and what it was sent */
function server(answers: Record<string, unknown>, rejected: { code: string }[] = []) {
  const pushed: { op: string; row: Record<string, unknown> }[] = [];
  const db = {
    rpc: async (_name: string, { changes }: { changes: (typeof pushed)[number][] }) => {
      pushed.push(...changes);
      return { data: { rejected, conflicts: [] }, error: null };
    },
    functions: {
      invoke: async (path: string) =>
        path in answers
          ? { data: answers[path], error: null }
          : { data: null, error: new Error('404') },
    },
  };
  return { db: db as unknown as SupabaseClient, pushed };
}
const place = { outcome: 'ok', upload_url: 'https://files.example/x', headers: { a: 'b' } };
const storage = (status: number) => {
  const put = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status }));
  vi.stubGlobal('fetch', put);
  return put;
};
afterEach(() => vi.unstubAllGlobals());

describe('sending a bill', () => {
  it('saves its row, puts the file in the storage and has the server look', async () => {
    const put = storage(200);
    const { db, pushed } = server({
      'files-upload-url': place,
      'files-complete': { uploaded: true },
    });
    expect(await sendBill(db, ITEM, pdf)).toBeNull();
    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toMatchObject({
      op: 'upsert',
      row: {
        item_id: 'item',
        vault_id: 'vault',
        mime_type: 'application/pdf',
        bytes: 3,
        source: 'web',
        sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      },
    });
    expect(put).toHaveBeenCalledWith(
      'https://files.example/x',
      expect.objectContaining({ method: 'PUT', headers: { a: 'b' }, body: pdf }),
    );
  });

  it.each([
    ['no room', { 'files-upload-url': { outcome: 'storage_full' } }, 200, 'full'],
    ['the storage refuses', { 'files-upload-url': place }, 403, 'failed'],
    [
      'it didn’t arrive whole',
      { 'files-upload-url': place, 'files-complete': { uploaded: false } },
      200,
      'failed',
    ],
  ])('takes the row away again: %s', async (_why, answers, status, problem) => {
    storage(status);
    const { db, pushed } = server(answers);
    expect(await sendBill(db, ITEM, pdf)).toBe(problem);
    expect(pushed.map((c) => c.op)).toEqual(['upsert', 'delete']);
    expect(pushed[1]!.row).toEqual({ id: pushed[0]!.row.id });
  });

  it('says when the file is already saved', async () => {
    const { db } = server({}, [{ code: 'duplicate' }]);
    expect(await sendBill(db, ITEM, pdf)).toBe('duplicate');
  });
});

it('refuses other kinds of file and big ones before sending', () => {
  expect(fileProblem({ type: 'text/html', size: 5 })).toBe('kind');
  expect(fileProblem({ type: 'image/png', size: 21 * 1024 * 1024 })).toBe('size');
  expect(fileProblem({ type: 'image/png', size: 5 })).toBeNull();
});

it('is off until the build knows the storage and the server has it', async () => {
  const on = server({ 'files-upload-url': { available: true } }).db;
  expect(await filesOn(on)).toBe(false);
  site.filesUrl = 'https://files.example';
  expect(await filesOn(on)).toBe(true);
  expect(await filesOn(server({ 'files-upload-url': { available: false } }).db)).toBe(false);
  site.filesUrl = null;
});
