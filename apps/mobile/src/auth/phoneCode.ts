// Phone number sign-in (FR-AUTH-7, 03_API_DESIGN.md section 3), beside email and never instead of it:
// a 6-digit code by SMS, Indian mobile numbers only. Also adding a second way in to an account
// (Settings > Ways to sign in): a phone to an email account, or an email to a phone account.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  type AuthErrorKey,
  type AuthResult,
  type CodeOptions,
  authErrorKey,
  isValidEmail,
  mayCreate,
  normaliseEmail,
} from './emailCode';

/**
 * The 10 digits of an Indian mobile number, or null. Takes what people type or paste: spaces, dashes,
 * +91, 91 or a leading 0. Only India, which also keeps SMS fraud to other countries out.
 */
export function mobileDigits(input: string): string | null {
  let d = input.replace(/[\s()-]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (/^91\d{10}$/.test(d)) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** As the auth server wants it: +919876543210 */
export const e164 = (digits: string) => `+91${digits}`;

/** As people read it: +91 98765 43210. Takes the server's 919876543210 or +919876543210 too. */
export function formatPhone(phone: string): string {
  const d = mobileDigits(phone);
  return d ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : phone;
}

/** Sends the code. `createUser` as for email: Log in never makes a new account by mistake. */
export async function requestPhoneCode(
  client: SupabaseClient,
  phone: string,
  options: CodeOptions,
): Promise<AuthResult> {
  const d = mobileDigits(phone);
  if (!d) return { ok: false, error: 'errorPhone' };
  if (options.createUser) {
    const may = await mayCreate(client, e164(d));
    if (!may.ok) return may;
  }
  const { error } = await client.auth.signInWithOtp({
    phone: e164(d),
    options: {
      shouldCreateUser: options.createUser,
      data: { language: options.language },
      captchaToken: await options.captcha?.(),
    },
  });
  if (!error) return { ok: true };
  const key = authErrorKey(error);
  return { ok: false, error: key === 'errorNoAccount' ? 'errorNoAccountPhone' : key };
}

export async function verifyPhoneCode(
  client: SupabaseClient,
  phone: string,
  code: string,
): Promise<AuthResult> {
  const d = mobileDigits(phone);
  if (!d) return { ok: false, error: 'errorPhone' };
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'errorCode' };
  const { error } = await client.auth.verifyOtp({ phone: e164(d), token: code, type: 'sms' });
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

export type SignInKind = 'email' | 'phone';

/**
 * Adds a way to sign in to the signed-in account: the auth server sends a code to the new email or
 * phone, and changes the account only once that code is typed (verifyAdded).
 */
export async function addSignIn(
  client: SupabaseClient,
  kind: SignInKind,
  value: string,
): Promise<AuthResult> {
  let change: { email: string } | { phone: string };
  if (kind === 'email') {
    if (!isValidEmail(value)) return { ok: false, error: 'errorEmail' };
    change = { email: normaliseEmail(value) };
  } else {
    const d = mobileDigits(value);
    if (!d) return { ok: false, error: 'errorPhone' };
    change = { phone: e164(d) };
  }
  const { error } = await client.auth.updateUser(change);
  return error ? { ok: false, error: authErrorKey(error) } : { ok: true };
}

export async function verifyAdded(
  client: SupabaseClient,
  kind: SignInKind,
  value: string,
  code: string,
): Promise<AuthResult> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'errorCode' };
  let error;
  if (kind === 'email') {
    ({ error } = await client.auth.verifyOtp({
      email: normaliseEmail(value),
      token: code,
      type: 'email_change',
    }));
  } else {
    const d = mobileDigits(value);
    if (!d) return { ok: false, error: 'errorPhone' };
    ({ error } = await client.auth.verifyOtp({
      phone: e164(d),
      token: code,
      type: 'phone_change',
    }));
  }
  if (error) return { ok: false, error: authErrorKey(error) };
  // The session's copy of the account changes with the next refresh; get it now, for Settings
  await client.auth.refreshSession().catch(() => undefined);
  return { ok: true };
}

/** True once the account has this email: an email change needs a code from the old address too */
export async function hasEmail(client: SupabaseClient, email: string): Promise<boolean> {
  const { data } = await client.auth.getUser();
  return normaliseEmail(data.user?.email ?? '') === normaliseEmail(email);
}

/**
 * Takes the phone number off the account (a lost or changed SIM). The server allows it only while a
 * confirmed email is left. False when it couldn't be done.
 */
export async function removePhone(client: SupabaseClient): Promise<boolean> {
  const { error } = await client.rpc('remove_sign_in_phone');
  if (error) return false;
  await client.auth.refreshSession().catch(() => undefined);
  return true;
}

export type { AuthErrorKey };
