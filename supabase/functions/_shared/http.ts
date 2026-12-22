// The one error shape every function returns (03_API_DESIGN.md section 2.3).
// Never put document content, names, phone numbers or emails in logs or messages.
import { timingSafeEqual } from '@std/crypto/timing-safe-equal';

export type ErrorCode =
  | 'invalid_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'method_not_allowed'
  | 'too_large'
  | 'upgrade_required'
  | 'rate_limited'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  method_not_allowed: 405,
  too_large: 413,
  upgrade_required: 426,
  rate_limited: 429,
  internal: 500,
};

const MESSAGES: Record<ErrorCode, { en: string; hi: string }> = {
  invalid_request: {
    en: 'Some details are missing or not valid.',
    hi: 'कुछ जानकारी गलत है या छूट गई है।',
  },
  unauthenticated: { en: 'Please sign in again.', hi: 'कृपया फिर से साइन इन करें।' },
  forbidden: { en: 'You don’t have access to this.', hi: 'आपके पास इसकी अनुमति नहीं है।' },
  not_found: { en: 'This could not be found.', hi: 'यह नहीं मिला।' },
  method_not_allowed: { en: 'This request is not supported.', hi: 'यह अनुरोध समर्थित नहीं है।' },
  too_large: { en: 'This file is too big.', hi: 'यह फ़ाइल बहुत बड़ी है।' },
  upgrade_required: {
    en: 'Please update the app to keep syncing.',
    hi: 'सिंक जारी रखने के लिए ऐप अपडेट करें।',
  },
  rate_limited: {
    en: 'Too many requests. Please wait a minute and try again.',
    hi: 'बहुत ज़्यादा अनुरोध हुए। एक मिनट रुककर फिर से कोशिश करें।',
  },
  internal: {
    en: 'Something went wrong. Please try again.',
    hi: 'कुछ गड़बड़ हुई। कृपया फिर से कोशिश करें।',
  },
};

export function newRequestId(): string {
  return `req_${crypto.randomUUID().replaceAll('-', '')}`;
}

export function json(body: unknown, requestId: string, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Request-Id': requestId },
  });
}

export function fail(
  code: ErrorCode,
  requestId: string,
  details?: Record<string, unknown>,
  message?: string,
): Response {
  const m = MESSAGES[code];
  return json(
    {
      error: {
        code,
        message: message ?? m.en,
        message_hi: m.hi,
        ...(details ? { details } : {}),
        request_id: requestId,
      },
    },
    requestId,
    STATUS[code],
  );
}

/** Compares a shared secret without giving away, by the time it takes, how much of it was right */
export function sameSecret(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => new TextEncoder().encode(s)) as [Uint8Array, Uint8Array];
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Lets the website's pages call a function from the browser. Any origin is fine: the caller's token
 * is the check, and no cookies are involved.
 */
export const withCors =
  (handler: (req: Request) => Promise<Response>) =>
  async (req: Request): Promise<Response> => {
    const res = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await handler(req);
    res.headers.set('Access-Control-Allow-Origin', '*');
    res.headers.set(
      'Access-Control-Allow-Headers',
      'authorization, apikey, content-type, x-client-info',
    );
    res.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    return res;
  };
