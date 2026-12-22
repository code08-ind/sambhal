// Phase 5 review: what stays hidden while its account doesn't exist yet. The local server has no email
// sender and no approved WhatsApp template, so both are off (messages.spec.ts stands them in as on).
import { button, expect, newUser, test, text } from '../helpers';

test('monthly summary and WhatsApp reminders are not offered while the server cannot send them', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  const answered = page.waitForResponse(
    (r) => r.url().includes('/functions/v1/message-settings') && r.request().method() === 'GET',
  );
  await page.goto('/settings/reminders');
  const status = (await (await answered).json()) as {
    email: { available: boolean };
    whatsapp: { available: boolean };
  };
  expect([status.email.available, status.whatsapp.available]).toEqual([false, false]);
  await expect(button(page, 'Monthly email digest, Plus')).toBeVisible();
  await expect(button(page, /^Monthly summary/)).toHaveCount(0);
  await expect(button(page, /^WhatsApp reminders/)).toHaveCount(0);
  await button(page, 'Monthly email digest, Plus').click();
  await expect(text(page, 'Coming with Sambhal Plus.')).toBeVisible();
});
