import type { text } from './text';

export type AuthProblem = keyof (typeof text)['en']['logIn']['errors'];

export function authProblem(
  e: { code?: string; status?: number },
  by: 'email' | 'phone' = 'email',
): AuthProblem {
  if (e.code === 'otp_disabled' || e.code === 'user_not_found')
    return by === 'phone' ? 'noAccountPhone' : 'noAccount';
  // 422 without a code of its own: our sender's answer (functions/auth-send-code)
  if (e.code === 'sms_send_failed' || (e.code === 'unknown' && e.status === 422)) return 'sms';
  if (e.code === 'captcha_failed') return 'robot';
  if (e.code === 'user_banned') return 'erased';
  if (e.code === 'otp_expired' || e.code === 'invalid_credentials') return 'code';
  if (e.code?.startsWith('over_') || e.status === 429) return 'tooMany';
  if (e.code === 'email_address_invalid' || e.code === 'validation_failed') return 'email';
  return 'failed';
}
