// Email one-time code sign-in (FR-AUTH-1, 03_API_DESIGN.md section 3). Takes the client as an argument,
// so the same code runs in the app and in tests against the local stack.
import type { SupabaseClient } from '@supabase/supabase-js';
import { REVIEW_EMAIL } from '@sambhal/shared';
import { config, functionsUrl } from '@/lib/config';
import { fetchWithin, SYNC_MS } from '@/lib/limits';

export type AuthErrorKey =
  | 'errorEmail'
  | 'errorNoAccount'
  | 'errorHasAccount'
  | 'errorCode'
  | 'errorErased'
  | 'errorTooMany'
  | 'errorNetwork'
  | 'errorRobot'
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

export interface CodeOptions {
  createUser: boolean;
  language: 'en' | 'hi';
  /** Shows the server that a person asks (captcha.tsx) */
  captcha?: () => Promise<string | undefined>;
}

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
  if (code === 'captcha_failed') return 'errorRobot';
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
 * so a typo on Log in doesn't silently make a new account, and Create account sends nothing to an address
 * that has one.
 */
export async function requestCode(
  client: SupabaseClient,
  email: string,
  options: CodeOptions,
): Promise<AuthResult> {
  if (!isValidEmail(email)) return { ok: false, error: 'errorEmail' };
  if (isReviewer(email)) return { ok: true }; // they have their code, and nobody reads that mailbox
  if (options.createUser) {
    const may = await mayCreate(client, normaliseEmail(email));
    if (!may.ok) return may;
  }
  const { error } = await client.auth.signInWithOtp({
    email: normaliseEmail(email),
    options: {
      shouldCreateUser: options.createUser,
      data: { language: options.language },
      captchaToken: await options.captcha?.(),
    },
  });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

const isReviewer = (email: string) => normaliseEmail(email) === REVIEW_EMAIL;

/** Google Play's reviewers (functions/review-sign-in): our server checks their code and gives a token for it */
async function verifyReviewer(client: SupabaseClient, code: string): Promise<AuthResult> {
  const res = await fetchWithin(SYNC_MS)(`${functionsUrl()}/review-sign-in`, {
    method: 'POST',
    headers: { apikey: config.supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  }).catch(() => null);
  if (res?.status === 429) return { ok: false, error: 'errorTooMany' };
  if (res?.status === 403 || res?.status === 404) return { ok: false, error: 'errorCode' };
  if (!res?.ok) return { ok: false, error: 'errorNetwork' };
  const { token_hash } = (await res.json()) as { token_hash: string };
  // 'email' fits an account made just now as well as one that was there
  const { error } = await client.auth.verifyOtp({ token_hash, type: 'email' });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

/** Checks the code; on success the client holds the new session */
export async function verifyCode(
  client: SupabaseClient,
  email: string,
  code: string,
): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'errorCode' };
  if (isReviewer(email)) return verifyReviewer(client, code);
  const { error } = await client.auth.verifyOtp({
    email: normaliseEmail(email),
    token: code,
    type: 'email',
  });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

/**
 * Whether an email or a number (+91...) may get a new account. The auth server would send a code either
 * way, so our own function is asked first (supabase/migrations/20261224200000_account_taken.sql): one that
 * has an account gets no code. Without an answer none is sent either.
 */
export async function mayCreate(client: SupabaseClient, address: string): Promise<AuthResult> {
  const { data, error } = await client.rpc('account_taken', { address });
  if (error) return { ok: false, error: authErrorKey(error) };
  if (data === 'no') return { ok: true };
  if (data === 'wait') return { ok: false, error: 'errorTooMany' };
  return { ok: false, error: address.includes('@') ? 'errorHasAccount' : 'errorHasAccountPhone' };
}
