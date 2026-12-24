// node --test scripts/copy-files.test.mjs
// With S3_TEST_URL, _KEY and _SECRET it also runs against a real S3 server (it checks the signatures).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { bucket, copyBack, copyFiles, tooMany, WAIT_MS } from './copy-files.mjs';

const xml = (s) => s.replaceAll('&', '&amp;').replaceAll("'", '&#39;').replaceAll('(', '&#x28;');
const store = { a: new Map(), b: new Map() };
let locked = false;
let broken = 0;
let cut = false;
const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, 'http://x');
  const [, name, ...rest] = url.pathname.split('/').map(decodeURIComponent);
  const key = rest.join('/');
  const held = store[name];
  const end = (status, body = '', headers = {}) => res.writeHead(status, headers).end(body);
  if (broken > 0) return (broken--, end(503));
  if (req.method === 'GET' && !key) {
    // Two on a page, so that every list needs more than one
    const prefix = url.searchParams.get('prefix');
    const keys = [...held.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = Number(url.searchParams.get('continuation-token') ?? 0);
    const more = start + 2 < keys.length;
    const page = keys.slice(start, start + 2).map((k) => {
      const f = held.get(k);
      return `<Contents><Key>${xml(k)}</Key><LastModified>${new Date(f.at).toISOString()}</LastModified><ETag>"${f.etag}"</ETag></Contents>`;
    });
    const whole = `<ListBucketResult><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${start + 2}</NextContinuationToken>` : ''}${page.join('')}</ListBucketResult>`;
    return end(200, cut ? whole.slice(0, -10) : whole);
  }
  if (req.method === 'GET') {
    const f = held.get(key);
    return f
      ? end(200, f.body, { 'content-type': f.type, 'x-amz-checksum-sha256': f.sum })
      : end(404);
  }
  if (req.method === 'PUT') {
    save(name, key, Buffer.concat(chunks), req.headers['content-type']);
    return end(200);
  }
  if (locked && key.startsWith('files/')) return end(409);
  held.delete(key);
  end(204);
});
function save(name, key, body, type = 'image/jpeg', at = Date.now()) {
  const data = Buffer.from(body);
  const hash = (how, as) => createHash(how).update(data).digest(as);
  store[name].set(key, {
    body: data,
    type,
    at,
    etag: hash('md5', 'hex'),
    sum: hash('sha256', 'base64'),
  });
}
let first, copy;
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  first = bucket({ endpoint, name: 'a', keyId: 'k', secret: 's' });
  copy = bucket({ endpoint, name: 'b', keyId: 'k', secret: 's' });
});
after(() => server.close());
beforeEach(() => {
  store.a.clear();
  store.b.clear();
  locked = false;
  broken = 0;
  cut = false;
});
const later = (ms) => ({ now: Date.now() + ms });

test('copies what is new, once', async () => {
  for (const k of ['u/1', 'u/2', "u/a b&(c)'.pdf", 'u/3', 'u/4']) save('a', k, k);
  const { n, problems } = await copyFiles(first, copy);
  assert.deepEqual([n.copied, problems], [5, []]);
  assert.deepEqual(store.b.get("files/u/a b&(c)'.pdf").body, Buffer.from("u/a b&(c)'.pdf"));
  assert.equal(store.b.get('files/u/1').type, 'image/jpeg');
  assert.equal((await copyFiles(first, copy)).n.copied, 0);
});

test('a deleted file stays three days, then its copy and mark go', async () => {
  save('a', 'u/1', 'x');
  save('a', 'u/2', 'y');
  await copyFiles(first, copy);
  store.a.delete('u/1');
  assert.equal((await copyFiles(first, copy)).n.removed, 0);
  assert.equal((await copyFiles(first, copy, later(WAIT_MS - 60_000))).n.removed, 0);
  assert.equal((await copyFiles(first, copy, later(WAIT_MS + 60_000))).n.removed, 1);
  assert.deepEqual([...store.b.keys()], ['files/u/2']);
});

test('a file that comes back loses its mark', async () => {
  save('a', 'u/1', 'x');
  await copyFiles(first, copy);
  store.a.clear();
  await copyFiles(first, copy);
  save('a', 'u/1', 'x');
  await copyFiles(first, copy, later(9e8));
  assert.deepEqual([...store.b.keys()], ['files/u/1']);
});

test('a copy the lock keeps waits for the next night, without a false alarm', async () => {
  save('a', 'u/1', 'x');
  await copyFiles(first, copy);
  store.a.clear();
  await copyFiles(first, copy);
  locked = true;
  const { n, problems } = await copyFiles(first, copy, later(9e8));
  assert.deepEqual([n.locked, n.removed, problems], [1, 0, []]);
  assert.deepEqual([...store.b.keys()].sort(), ['files/u/1', 'gone/u/1']);
});

test('many files gone at once: the copies stay and the run fails, unless allowed', async () => {
  for (let i = 0; i < 30; i++) save('a', `u/${i}`, String(i));
  await copyFiles(first, copy);
  store.a.clear();
  await copyFiles(first, copy);
  const { n, problems } = await copyFiles(first, copy, later(9e8));
  assert.equal(n.removed, 0);
  assert.match(problems.join(), /30 of 30 files are gone/);
  assert.equal((await copyFiles(first, copy, { ...later(9e8), allowMany: true })).n.removed, 30);
  assert.equal(store.b.size, 0);
  assert.deepEqual([tooMany(20, 20), tooMany(21, 40), tooMany(100, 1000)], [false, true, false]);
});

test('a list that is cut off, or no answer, deletes nothing', async () => {
  save('a', 'u/1', 'x');
  await copyFiles(first, copy);
  cut = true;
  await assert.rejects(copyFiles(first, copy, later(9e8)), /cut off/);
  cut = false;
  broken = 3;
  await assert.rejects(copyFiles(first, copy, later(9e8)), /503/);
  broken = 2; // and a short trouble is tried again
  assert.deepEqual((await copyFiles(first, copy)).problems, []);
  assert.deepEqual([...store.b.keys()], ['files/u/1']);
});

test('a damaged file is not copied, and the others are', async () => {
  save('a', 'u/1', 'x');
  save('a', 'u/2', 'y');
  store.a.get('u/1').body = Buffer.from('z');
  const { n, problems } = await copyFiles(first, copy);
  assert.equal(n.copied, 1);
  assert.match(problems.join(), /1 files could not be copied .*damaged/);
});

test('puts back only the listed files that are missing', async () => {
  for (const k of ['u/1', 'u/2', 'u/deleted']) save('a', k, k);
  await copyFiles(first, copy);
  store.a.delete('u/1');
  store.a.delete('u/deleted');
  const { n, problems } = await copyBack(['u/1', 'u/2', 'u/never'], copy, first);
  assert.deepEqual(n, { listed: 3, back: 1, nowhere: 1 });
  assert.equal(problems.length, 1);
  assert.deepEqual([...store.a.keys()].sort(), ['u/1', 'u/2']);
});

test('a real S3 server takes the signatures', { skip: !process.env.S3_TEST_URL }, async () => {
  const open = (name, secret = process.env.S3_TEST_SECRET) =>
    bucket({ endpoint: process.env.S3_TEST_URL, name, keyId: process.env.S3_TEST_KEY, secret });
  const [a, b] = [open('files-a'), open('files-b')];
  const key = "u/a b&(c)'+é.pdf";
  await a.put(key, 'bill', 'application/pdf');
  await a.put('u/2', 'two', 'image/png');
  const { n, problems } = await copyFiles(a, b);
  assert.deepEqual([n.copied, problems], [2, []]);
  assert.equal((await copyFiles(a, b)).n.copied, 0);
  assert.equal((await b.get(`files/${key}`)).body.toString(), 'bill');
  assert.equal((await b.get(`files/${key}`)).type, 'application/pdf');
  await a.remove(key);
  await copyFiles(a, b);
  assert.equal((await copyFiles(a, b, later(9e8))).n.removed, 1);
  assert.equal(await b.get(`files/${key}`), null);
  await assert.rejects(open('files-a', 'wrong').list(), /403/);
});
