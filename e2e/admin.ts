// Logging in to the team's panel (apps/web /admin), for the tests that need it
import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';
import { latestCode, SITE } from './helpers';

/** The six digits an authenticator app shows for this key now (RFC 6238) */
export function digits(key: string, at = Date.now()) {
  const bits = [...key.replace(/=+$/, '')]
    .map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'))
    .join('');
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac('sha1', secret).update(count).digest();
  const n = (mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000;
  return String(n).padStart(6, '0');
}

/** `used`: every code sent to this address before */
export async function logIn(page: Page, email: string, used: string[] = []) {
  if (!used.length) used.push(await latestCode(email)); // the one that made the account
  await page.waitForTimeout(1100); // the auth server sends one code a second to an address
  await page.goto(`${SITE}/admin`);
  await page.locator('#email').fill(email);
  await page.locator('#email').press('Enter');
  used.push(await latestCode(email, used));
  await page.locator('#code').fill(used.at(-1)!);
  await page.locator('#code').press('Enter');
}
export const code = (page: Page) => page.getByRole('textbox', { name: '6-digit code' });

/** The first log-in of somebody just put on the team: sets the authenticator app up and goes in */
export async function setUpAndEnter(page: Page, email: string) {
  await logIn(page, email);
  await page.getByRole('img', { name: /QR code/ }).waitFor();
  const key = (await page.locator('code').textContent()) ?? '';
  await code(page).fill(digits(key));
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('navigation').waitFor();
}
