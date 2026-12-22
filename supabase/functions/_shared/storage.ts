// File storage: a private Cloudflare R2 bucket, through its S3 interface. Files go straight between
// the phone and R2 with signed addresses (03_API_DESIGN.md section 5); they never pass through here.
import { AwsClient } from 'aws4fetch';

export interface StorageConfig {
  /** https://<account>.r2.cloudflarestorage.com */
  endpoint: string;
  bucket: string;
  /** Where the Email Worker keeps forwarded bills (keys start with inbound/) */
  inboundBucket: string;
  keyId: string;
  secret: string;
}

/** Null until the R2 settings exist: file backup is off and the app says nothing about it */
export function storageConfig(): StorageConfig | null {
  const endpoint = Deno.env.get('R2_ENDPOINT')?.replace(/\/+$/, '');
  const bucket = Deno.env.get('R2_BUCKET');
  const keyId = Deno.env.get('R2_ACCESS_KEY_ID');
  const secret = Deno.env.get('R2_SECRET_ACCESS_KEY');
  if (!endpoint || !bucket || !keyId || !secret) return null;
  const inboundBucket = Deno.env.get('R2_INBOUND_BUCKET') || 'sambhal-inbound';
  return { endpoint, bucket, inboundBucket, keyId, secret };
}

/** How long a signed address works */
export const URL_SECONDS = 600;
/** For a question to storage, not for moving a file */
const TIMEOUT_MS = 10_000;

const aws = (c: StorageConfig) =>
  new AwsClient({
    accessKeyId: c.keyId,
    secretAccessKey: c.secret,
    service: 's3',
    region: 'auto',
    retries: 0,
  });

const address = (c: StorageConfig, key: string) =>
  new URL(
    `${c.endpoint}/${key.startsWith('inbound/') ? c.inboundBucket : c.bucket}/${key
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`,
  );

const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
export const checksum = (sha256: string) => btoa(String.fromCharCode(...fromHex(sha256)));

export interface FileFacts {
  file_key: string;
  mime_type: string;
  bytes: number;
  sha256: string;
}

/**
 * An address that takes this one file and nothing else: type, length and fingerprint are part of the
 * signature, and storage checks the fingerprint against what arrives.
 */
export async function uploadUrl(c: StorageConfig, f: FileFacts) {
  const url = address(c, f.file_key);
  url.searchParams.set('X-Amz-Expires', String(URL_SECONDS));
  const headers = { 'Content-Type': f.mime_type, 'x-amz-checksum-sha256': checksum(f.sha256) };
  const signed = await aws(c).sign(url, {
    method: 'PUT',
    headers: { ...headers, 'Content-Length': String(f.bytes) },
    aws: { signQuery: true, allHeaders: true },
  });
  // The phone's HTTP library sets Content-Length itself, from the file
  return { url: signed.url, headers };
}

/** An address to fetch a file from. `name` is what a browser saves it as. */
export async function downloadUrl(c: StorageConfig, key: string, mime: string, name: string) {
  const url = address(c, key);
  url.searchParams.set('X-Amz-Expires', String(URL_SECONDS));
  url.searchParams.set('response-content-type', mime);
  url.searchParams.set('response-content-disposition', `inline; filename="${name}"`);
  url.searchParams.set('response-cache-control', 'private, no-store');
  return (await aws(c).sign(url, { method: 'GET', aws: { signQuery: true } })).url;
}

/**
 * Sends it, and once more if there was no answer: a kept connection can close just as it is used again.
 * All of these can safely be done twice.
 */
async function send(req: Request, fetcher: typeof fetch): Promise<Response> {
  const again = req.clone();
  try {
    return await fetcher(req, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    if (!(e instanceof TypeError)) throw e; // it took too long: not twice
    return await fetcher(again, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  }
}

/** Is the whole file there? Throws when storage can't be asked. */
export async function hasFile(
  c: StorageConfig,
  f: Pick<FileFacts, 'file_key' | 'bytes' | 'sha256'>,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const req = await aws(c).sign(address(c, f.file_key), {
    method: 'HEAD',
    headers: { 'x-amz-checksum-mode': 'ENABLED' },
  });
  const res = await send(req, fetcher);
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`storage answered ${res.status}`);
  const sum = res.headers.get('x-amz-checksum-sha256');
  return (
    Number(res.headers.get('Content-Length')) === f.bytes && (!sum || sum === checksum(f.sha256))
  );
}

/** Keeps a file the server itself has (a WhatsApp bill). Throws when storage refuses. */
export async function putFile(
  c: StorageConfig,
  key: string,
  mime: string,
  body: ArrayBuffer,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const req = await aws(c).sign(address(c, key), {
    method: 'PUT',
    headers: { 'Content-Type': mime },
    body,
  });
  const res = await send(req, fetcher);
  await res.body?.cancel();
  if (!res.ok) throw new Error(`storage answered ${res.status}`);
}

/** A file from the storage, or 'gone' */
export async function getFile(
  c: StorageConfig,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<Response | 'gone'> {
  const res = await send(await aws(c).sign(address(c, key), { method: 'GET' }), fetcher);
  if (res.ok) return res;
  await res.body?.cancel();
  if (res.status === 404) return 'gone';
  throw new Error(`storage answered ${res.status}`);
}

/** True when the file is gone (also when it never was there) */
export async function removeFile(
  c: StorageConfig,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const req = await aws(c).sign(address(c, key), { method: 'DELETE' });
  const res = await send(req, fetcher);
  await res.body?.cancel();
  return res.ok || res.status === 404;
}
