// The one error shape every function returns (03_API_DESIGN.md section 2.3).
// Never put document content, names, phone numbers or emails in logs or messages.

export type ErrorCode =
  | 'invalid_request'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'method_not_allowed'
  | 'too_large'
  | 'upgrade_required'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  method_not_allowed: 405,
  too_large: 413,
  upgrade_required: 426,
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
