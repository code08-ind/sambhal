// Email one-time code sign-in (FR-AUTH-1, 03_API_DESIGN.md section 3). Takes the client as an argument,
// so the same code runs in the app and in tests against the local stack.
import type { SupabaseClient } from '@supabase/supabase-js';

export type AuthErrorKey =
  | 'errorEmail'
  | 'errorNoAccount'
  | 'errorHasAccount'
  | 'errorCode'
  | 'errorErased'
  | 'errorTooMany'
  | 'errorNetwork'
  // Phone sign-in and adding a way to sign in (phoneCode.ts)
  | 'errorPhone'
  | 'errorNoAccountPhone'
  | 'errorHasAccountPhone'
  | 'errorPhoneTaken'
  | 'errorEmailTaken'
  | 'errorSms'
  | 'errorPhoneOff'
  // google.ts
  | 'errorGoogle'
  | 'errorGoogleTaken';

export type AuthResult = { ok: true } | { ok: false; error: AuthErrorKey };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL.test(email.trim());
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Maps Supabase Auth errors to the messages the screens show (never shows raw server text) */
export function authErrorKey(
  error: { code?: string; status?: number; name?: string } | null | undefined,
): AuthErrorKey {
  const code = error?.code ?? '';
  if (error?.name === 'AuthRetryableFetchError' || error?.status === 0) return 'errorNetwork';
  if (code === 'otp_disabled' || code === 'user_not_found') return 'errorNoAccount';
  if (code === 'user_banned') return 'errorErased';
  if (code === 'otp_expired' || code === 'invalid_credentials') return 'errorCode';
  if (code.startsWith('over_') || error?.status === 429) return 'errorTooMany';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'errorEmail';
  if (code === 'phone_exists') return 'errorPhoneTaken';
  if (code === 'email_exists') return 'errorEmailTaken';
  // 422 without a code of its own: our sender's answer (functions/auth-send-code)
  if (code === 'sms_send_failed' || (code === 'unknown' && error?.status === 422))
    return 'errorSms';
  if (code === 'phone_provider_disabled') return 'errorPhoneOff';
  return 'errorNetwork';
}

/**
 * Sends a 6-digit code. `createUser` is true on Create account and false on Log in,
 * so a typo on Log in doesn't silently make a new account.
 */
export async function requestCode(
  client: SupabaseClient,
  email: string,
  options: { createUser: boolean; language: 'en' | 'hi' },
): Promise<AuthResult> {
  if (!isValidEmail(email)) return { ok: false, error: 'errorEmail' };
  const { error } = await client.auth.signInWithOtp({
    email: normaliseEmail(email),
    options: { shouldCreateUser: options.createUser, data: { language: options.language } },
  });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

/** Checks the code; on success the client holds the new session */
export async function verifyCode(
  client: SupabaseClient,
  email: string,
  code: string,
): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'errorCode' };
  const { error } = await client.auth.verifyOtp({
    email: normaliseEmail(email),
    token: code,
    type: 'email',
  });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

// Accounts made here since the app was opened, by address: asking for another code before the first one is
// typed ("Change", then the same address again) is still creating that account
const begun = new Set<string>();

/**
 * Create account. The server makes no difference between a new address and one that has an account: it
 * sends a code to both. So it is first asked as for Log in; only an address it doesn't know gets an
 * account. For one it knows the code is on its way too, so Log in can go straight to typing it.
 */
export async function signUpWith(
  address: string,
  ask: (createUser: boolean) => Promise<AuthResult>,
): Promise<AuthResult> {
  if (!begun.has(address)) {
    const known = await ask(false);
    if (known.ok)
      return {
        ok: false,
        error: address.includes('@') ? 'errorHasAccount' : 'errorHasAccountPhone',
      };
    if (known.error !== 'errorNoAccount' && known.error !== 'errorNoAccountPhone') return known;
  }
  const made = await ask(true);
  if (made.ok) begun.add(address);
  return made;
}
