// Email forwarding (FR-CAP-6): settings, and the signature shared with the Cloudflare Worker
// (workers/email-inbound/src/sign.ts does the same; both are tested against one known value).

export interface InboundConfig {
  /** Forwarding addresses are <something>@domain */
  domain: string;
  /** Shared with the Worker; signs calls both ways */
  secret: string;
  /** The Worker's address, for reading the files it kept */
  filesUrl: string;
}

/** Null until the domain and the Worker exist: the app then hides email forwarding */
export function inboundConfig(): InboundConfig | null {
  const env = (name: string) => Deno.env.get(`INBOUND_${name}`)?.trim() ?? '';
  const config = {
    domain: env('DOMAIN').toLowerCase(),
    secret: env('SECRET'),
    filesUrl: env('FILES_URL').replace(/\/+$/, ''),
  };
  return Object.values(config).every(Boolean) ? config : null;
}

export const MAX_AGE_SECONDS = 300;
const text = new TextEncoder();
const hmacKey = (secret: string, use: 'sign' | 'verify') =>
  crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    use,
  ]);

/** Hex HMAC-SHA256 over "<timestamp>.<payload>" */
export async function sign(secret: string, timestamp: string, payload: string): Promise<string> {
  const mac = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret, 'sign'),
    text.encode(`${timestamp}.${payload}`),
  );
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Checks X-Sambhal-Timestamp and X-Sambhal-Signature. crypto.subtle.verify compares in constant time. */
export async function signed(
  headers: Headers,
  secret: string,
  payload: string,
  now = Date.now(),
): Promise<boolean> {
  const timestamp = headers.get('X-Sambhal-Timestamp') ?? '';
  const hex = /^[0-9a-f]{64}$/.exec(headers.get('X-Sambhal-Signature') ?? '')?.[0];
  if (!/^\d{10}$/.test(timestamp) || !hex) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  return crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret, 'verify'),
    Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16)),
    text.encode(`${timestamp}.${payload}`),
  );
}

/** A kept file, or 'gone' */
export async function fetchKept(
  config: InboundConfig,
  key: string,
  fetcher: typeof fetch = fetch,
): Promise<Response | 'gone'> {
  const path = `/files/${key}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const res = await fetcher(config.filesUrl + path, {
    headers: {
      'X-Sambhal-Timestamp': timestamp,
      'X-Sambhal-Signature': await sign(config.secret, timestamp, `GET ${path}`),
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return res;
  await res.body?.cancel();
  if (res.status === 404) return 'gone';
  throw new Error(`files answered ${res.status}`);
}
