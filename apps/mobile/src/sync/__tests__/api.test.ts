import { createHttpSyncApi, SyncHttpError } from '../api';

const answer = (status: number, body: unknown) =>
  jest.fn(async () => ({
    ok: status < 400,
    status,
    statusText: 'status',
    json: async () => {
      if (body === undefined) throw new Error('not JSON');
      return body;
    },
  })) as unknown as jest.MockedFunction<typeof fetch>;
const api = (fetchImpl: typeof fetch, token: string | null = 'tok') =>
  createHttpSyncApi({
    functionsUrl: 'https://x.test/functions/v1',
    apiKey: 'key',
    getAccessToken: async () => token,
    appVersion: 'app/1.0.3',
    language: () => 'hi',
    fetchImpl,
  });
const pull = { since: 5, limit: 500, schema_version: 1 };

it('asks for rows as the signed-in user', async () => {
  const fetchImpl = answer(200, { rows: {} });
  await api(fetchImpl).pull({ ...pull, vault_id: 'v1' });
  const [url, init] = fetchImpl.mock.calls[0]!;
  expect(url).toBe(
    'https://x.test/functions/v1/sync-pull?since=5&limit=500&schema_version=1&vault_id=v1',
  );
  expect(init?.headers).toMatchObject({
    Authorization: 'Bearer tok',
    'X-App-Version': 'app/1.0.3',
    'Accept-Language': 'hi',
  });
});

it('never calls the server signed out', async () => {
  const fetchImpl = answer(200, {});
  await expect(api(fetchImpl, null).pull(pull)).rejects.toMatchObject({ status: 401 });
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('passes on the server’s reason, also when the answer is not JSON', async () => {
  const old = api(answer(426, { error: { code: 'upgrade_required', message: 'Update' } }));
  const error = await old
    .push({ device_id: 'd', schema_version: 1, changes: [] })
    .catch((e: unknown) => e);
  expect(error).toBeInstanceOf(SyncHttpError);
  expect(error).toMatchObject({ code: 'upgrade_required', upgradeRequired: true });
  await expect(api(answer(502, undefined)).pull(pull)).rejects.toMatchObject({
    status: 502,
    code: 'internal',
  });
});
