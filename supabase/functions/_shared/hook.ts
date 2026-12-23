// Checks calls from Supabase's auth server, signed as standardwebhooks.com says: HMAC-SHA256 over
// "<id>.<time>.<body>" with the secret shown when the hook is made ("v1,whsec_<base64>").
import { decodeBase64 } from '@std/encoding/base64';

const TOLERANCE_S = 5 * 60;

export async function hookSignatureValid(
  body: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
): Promise<boolean> {
  const id = headers.get('webhook-id');
  const time = headers.get('webhook-timestamp') ?? '';
  // An old call can't be sent again later
  if (!id || !/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > TOLERANCE_S) return false;
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      'raw',
      decodeBase64(secret.replace(/^v1,whsec_/, '')),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  } catch {
    return false;
  }
  const signed = new TextEncoder().encode(`${id}.${time}.${body}`);
  // Several, with spaces between, while a secret is being changed
  for (const part of (headers.get('webhook-signature') ?? '').split(' ')) {
    if (!part.startsWith('v1,')) continue;
    try {
      if (await crypto.subtle.verify('HMAC', key, decodeBase64(part.slice(3)), signed)) return true;
    } catch {
      // Not base64
    }
  }
  return false;
}
