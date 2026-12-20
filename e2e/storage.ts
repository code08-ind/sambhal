// Stands in for Cloudflare R2 (S3): keeps files in memory and is as strict as the real one about
// signatures, sizes and fingerprints. Written from Amazon's description of the signature, not with
// the library the functions use, so that each checks the other.
import { createHash, createHmac } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';

export const STORAGE_PORT = 8791;
/** The made-up values the functions are served with (README.md) */
const SECRET = process.env.E2E_R2_SECRET ?? 'made-up-r2-secret';

const hmac = (key: string | Buffer, data: string) =>
  createHmac('sha256', key).update(data).digest();
const hex = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const enc = (s: string) =>
  encodeURIComponent(s).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** Is the request signed with the secret, in its address or its Authorization header? */
function signed(req: IncomingMessage, url: URL): boolean {
  const q = url.searchParams;
  const inUrl = q.has('X-Amz-Signature');
  const auth = /Credential=([^,]+), ?SignedHeaders=([^,]+), ?Signature=(\w+)/.exec(
    req.headers.authorization ?? '',
  );
  const credential = inUrl ? q.get('X-Amz-Credential')! : auth?.[1];
  const names = inUrl ? q.get('X-Amz-SignedHeaders')! : auth?.[2];
  const signature = inUrl ? q.get('X-Amz-Signature') : auth?.[3];
  const at = inUrl ? q.get('X-Amz-Date')! : (req.headers['x-amz-date'] as string);
  if (!credential || !names || !signature || !at) return false;
  if (inUrl) {
    const made = Date.parse(
      at.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, '$1-$2-$3T$4:$5:$6Z'),
    );
    if (Date.now() > made + Number(q.get('X-Amz-Expires')) * 1000) return false;
  }
  const [, day, region, service] = credential.split('/') as [string, string, string, string];
  const query = [...q]
    .filter(([k]) => k !== 'X-Amz-Signature')
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .sort()
    .join('&');
  const request = [
    req.method,
    url.pathname,
    query,
    ...names.split(';').map((n) => `${n}:${String(req.headers[n] ?? '').trim()}`),
    '',
    names,
    inUrl ? 'UNSIGNED-PAYLOAD' : (req.headers['x-amz-content-sha256'] ?? hex('')),
  ].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', at, scope, hex(request)].join('\n');
  const key = [day, region, service, 'aws4_request'].reduce<string | Buffer>(
    (k, part) => hmac(k, part),
    `AWS4${SECRET}`,
  );
  return hmac(key, toSign).toString('hex') === signature;
}

export function startStorage(): Promise<Server> {
  const files = new Map<string, { data: Buffer; type: string; sum: string }>();
  const server = createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => parts.push(d));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      res.setHeader('Access-Control-Allow-Origin', '*');
      const end = (status: number, body?: Buffer | string) => res.writeHead(status).end(body);
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, PUT');
        res.setHeader('Access-Control-Allow-Headers', 'content-type, x-amz-checksum-sha256');
        return end(204);
      }
      if (!signed(req, url)) return end(403, 'SignatureDoesNotMatch');
      const key = url.pathname;
      if (req.method === 'PUT') {
        const data = Buffer.concat(parts);
        const sum = createHash('sha256').update(data).digest('base64');
        if (sum !== req.headers['x-amz-checksum-sha256']) return end(400, 'BadDigest');
        files.set(key, { data, sum, type: req.headers['content-type'] ?? '' });
        return end(200);
      }
      if (req.method === 'DELETE') {
        files.delete(key);
        return end(204);
      }
      const f = files.get(key);
      if (!f) return end(404);
      res.setHeader('Content-Type', f.type);
      res.setHeader('Content-Length', f.data.length);
      res.setHeader('x-amz-checksum-sha256', f.sum);
      return end(200, req.method === 'HEAD' ? undefined : f.data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(STORAGE_PORT, () => resolve(server));
  });
}
