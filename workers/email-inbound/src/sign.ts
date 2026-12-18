// The signature shared with the Edge Functions (supabase/functions/_shared/inbound.ts does the same)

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
