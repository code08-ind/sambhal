// Deletes the accounts the tests made (and their sign-in mails), whatever happened to the tests.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { ACCOUNTS_FILE, deleteAccountRows } from './helpers';

export default async function globalTeardown() {
  if (!existsSync(ACCOUNTS_FILE)) return;
  const emails = new Set(readFileSync(ACCOUNTS_FILE, 'utf8').split('\n').filter(Boolean));
  for (const email of emails) {
    try {
      deleteAccountRows(email);
    } catch (e) {
      console.warn(`could not delete ${email}: ${(e as Error).message}`);
    }
  }
  rmSync(ACCOUNTS_FILE);
}
