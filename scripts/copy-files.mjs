// The second copy of the bill files (.github/workflows/backup.yml, every night). The database backup
// has no files in it, and R2 keeps each only once: a wrong delete or a stolen token would lose bills.
//
//   node scripts/copy-files.mjs                 new files into the copy bucket, files gone for 3 days out
//   node scripts/copy-files.mjs --back < keys   puts the listed files back where they are missing:
//     psql "<database address>" -Atc "select file_key from documents where upload_state = 'uploaded'"
//
// In the copy bucket: files/<key> is the file; gone/<key> says since when it is missing from the first.
// An erased account's files must be gone everywhere within 35 days (privacy policy): 30 until they leave
// the first bucket, up to one until it is seen here, 3 days of waiting, and a night to spare.
// Keys and file names are never printed: the log may be read by more people than the files.
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DAY_MS = 86_400_000;
/** An hour less: the nightly run doesn't start at the same minute every night */
export const WAIT_MS = 3 * DAY_MS - 3_600_000;
const AT_ONCE = 8;

const sha256 = (data, as) => createHash('sha256').update(data).digest(as);
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const encode = (s) =>
  encodeURIComponent(s).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
const NAMED = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
const unXml = (s) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(quot|apos|lt|gt|amp));/gi, (_, hex, dec, named) =>
    named
      ? NAMED[named.toLowerCase()]
      : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
  );

/** One bucket, through R2's S3 interface */
export function bucket({ endpoint, name, keyId, secret }, fetcher = fetch) {
  async function call(method, key, { query = {}, headers = {}, body } = {}) {
    const { host, origin } = new URL(endpoint);
    const path = `/${name}${key ? `/${key.split('/').map(encode).join('/')}` : ''}`;
    const search = Object.keys(query)
      .sort()
      .map((k) => `${encode(k)}=${encode(query[k])}`)
      .join('&');
    // A connection that breaks, or a storage that is busy, gets two more tries
    for (let attempt = 1; ; attempt++) {
      const time = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
      const day = time.slice(0, 8);
      const hash = sha256(body ?? '', 'hex');
      const all = { ...headers, host, 'x-amz-content-sha256': hash, 'x-amz-date': time };
      const names = Object.keys(all).sort();
      const request = [
        method,
        path,
        search,
        ...names.map((n) => `${n}:${all[n]}`),
        '',
        names.join(';'),
        hash,
      ].join('\n');
      const scope = `${day}/auto/s3/aws4_request`;
      const signingKey = [day, 'auto', 's3', 'aws4_request'].reduce(hmac, `AWS4${secret}`);
      const signature = createHmac('sha256', signingKey)
        .update(['AWS4-HMAC-SHA256', time, scope, sha256(request, 'hex')].join('\n'))
        .digest('hex');
      delete all.host; // fetch sets it
      let res;
      try {
        res = await fetcher(`${origin}${path}${search ? `?${search}` : ''}`, {
          method,
          headers: {
            ...all,
            Authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
          },
          body,
          signal: AbortSignal.timeout(60_000),
        });
        if (res.status < 500 && res.status !== 429) return res;
        await res.body?.cancel();
      } catch (e) {
        if (attempt === 3) throw new Error(`${method} in ${name}: no answer`, { cause: e });
      }
      if (attempt === 3) throw new Error(`${method} in ${name}: ${res.status}`);
      await new Promise((r) => setTimeout(r, attempt * 500));
    }
  }

  const refuse = async (method, res) => {
    await res.body?.cancel();
    throw new Error(`${method} in ${name}: ${res.status}`);
  };

  return {
    /** Every file under `prefix`: key without the prefix -> { etag, at } */
    async list(prefix = '') {
      const found = new Map();
      let token;
      do {
        const res = await call('GET', '', {
          query: { 'list-type': '2', prefix, ...(token && { 'continuation-token': token }) },
        });
        if (!res.ok) await refuse('LIST', res);
        const xml = await res.text();
        // Half an answer would look like files that are gone
        if (!/<\/ListBucketResult>\s*$/.test(xml)) throw new Error(`LIST in ${name}: cut off`);
        const field = (s, tag) => unXml(s.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] ?? '');
        for (const [, one] of xml.matchAll(/<Contents>(.*?)<\/Contents>/gs)) {
          found.set(field(one, 'Key').slice(prefix.length), {
            etag: field(one, 'ETag'),
            at: Date.parse(field(one, 'LastModified')),
          });
        }
        token = field(xml, 'IsTruncated') === 'true' ? field(xml, 'NextContinuationToken') : '';
        if (token === '' && field(xml, 'IsTruncated') === 'true')
          throw new Error(`LIST in ${name}: no next page`);
      } while (token);
      return found;
    },
    /** The file, checked against the fingerprint it was stored with; null when it isn't there */
    async get(key) {
      const res = await call('GET', key, { headers: { 'x-amz-checksum-mode': 'ENABLED' } });
      if (res.status === 404) return (await res.body?.cancel(), null);
      if (!res.ok) await refuse('GET', res);
      const body = Buffer.from(await res.arrayBuffer());
      const sum = res.headers.get('x-amz-checksum-sha256');
      if (sum && sum !== sha256(body, 'base64'))
        throw new Error(`GET in ${name}: a file is damaged`);
      return { body, type: res.headers.get('content-type') ?? 'application/octet-stream' };
    },
    async put(key, body, type) {
      const res = await call('PUT', key, {
        headers: { 'content-type': type, 'x-amz-checksum-sha256': sha256(body, 'base64') },
        body,
      });
      if (!res.ok) await refuse('PUT', res);
      await res.body?.cancel();
    },
    /** False when the bucket's lock still keeps it */
    async remove(key) {
      const res = await call('DELETE', key);
      await res.body?.cancel();
      if (res.ok || res.status === 404) return true;
      if (res.status === 403 || res.status === 409) return false;
      throw new Error(`DELETE in ${name}: ${res.status}`);
    },
  };
}

/** Runs `job` on all of them, a few at a time, and counts those that threw */
async function each(items, job) {
  const queue = [...items];
  let failed = 0;
  let why;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (queue.length) {
        try {
          await job(queue.shift());
        } catch (e) {
          failed++;
          why ??= e.message;
        }
      }
    }),
  );
  return { failed, why };
}

/** Too many gone at once to be people deleting their own bills */
export const tooMany = (gone, copies) => gone > 20 && gone > copies / 4;

export async function copyFiles(from, to, { now = Date.now(), allowMany = false } = {}) {
  // The copies first: a file added in between is then only copied again, never taken for gone
  const copies = await to.list('files/');
  const marks = await to.list('gone/');
  const files = await from.list();
  const n = { files: files.size, copied: 0, missing: 0, removed: 0, locked: 0 };
  const problems = [];
  const note = (what, { failed, why }) => failed && problems.push(`${failed} ${what} (${why})`);

  const fresh = [...files].filter(([key, f]) => copies.get(key)?.etag !== f.etag);
  note(
    'files could not be copied',
    await each(fresh, async ([key]) => {
      const file = await from.get(key);
      if (!file) return; // deleted meanwhile
      await to.put(`files/${key}`, file.body, file.type);
      n.copied++;
    }),
  );
  // Back again, or the copy is gone too: the mark has no use
  const old = [...marks.keys()].filter((key) => files.has(key) || !copies.has(key));
  note('marks stay', await each(old, (key) => to.remove(`gone/${key}`)));

  const missing = [...copies.keys()].filter((key) => !files.has(key));
  n.missing = missing.length;
  note(
    'missing files could not be marked',
    await each(
      missing.filter((key) => !marks.has(key)),
      (key) => to.put(`gone/${key}`, '', 'text/plain'),
    ),
  );
  if (tooMany(missing.length, copies.size) && !allowMany) {
    problems.push(
      `${missing.length} of ${copies.size} files are gone from the first bucket. Their copies are kept. ` +
        'If that is right, run this workflow by hand with "allow_many"; if not, put them back (scripts/copy-files.mjs --back)',
    );
    return { n, problems };
  }
  const due = missing.filter((key) => marks.has(key) && now - marks.get(key).at >= WAIT_MS);
  note(
    'copies could not be deleted',
    await each(due, async (key) => {
      if (!(await to.remove(`files/${key}`))) return void n.locked++;
      await to.remove(`gone/${key}`);
      n.removed++;
    }),
  );
  return { n, problems };
}

/** Puts files back that the first bucket has lost. Only the listed ones: the rest were deleted on purpose. */
export async function copyBack(keys, copy, first) {
  const there = await first.list();
  const n = { listed: keys.length, back: 0, nowhere: 0 };
  const { failed, why } = await each(
    keys.filter((key) => !there.has(key)),
    async (key) => {
      const file = await copy.get(`files/${key}`);
      if (!file) return void n.nowhere++;
      await first.put(key, file.body, file.type);
      n.back++;
    },
  );
  const problems = failed ? [`${failed} files could not be put back (${why})`] : [];
  if (n.nowhere) problems.push(`${n.nowhere} listed files are in neither bucket`);
  return { n, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const need = (name) => {
    if (!process.env[name]) throw new Error(`${name} is not set`);
    return process.env[name];
  };
  const open = (name, as) =>
    bucket({
      endpoint: need('ENDPOINT'),
      name: need(name),
      keyId: need(`${as}_KEY_ID`),
      secret: need(`${as}_SECRET`),
    });
  const files = open('FILES_BUCKET', 'FILES');
  const copy = open('COPY_BUCKET', 'COPY');
  const { n, problems } = process.argv.includes('--back')
    ? await copyBack(readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean), copy, files)
    : await copyFiles(files, copy, { allowMany: process.env.ALLOW_MANY === 'true' });
  console.log(
    Object.entries(n)
      .map(([what, count]) => `${what}: ${count}`)
      .join(', '),
  );
  for (const p of problems) console.error(p);
  if (problems.length) process.exit(1);
}
