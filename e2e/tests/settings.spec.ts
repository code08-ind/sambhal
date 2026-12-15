import {
  button,
  expect,
  expectSql,
  field,
  lit,
  newUser,
  radio,
  test,
  text,
  userId,
} from '../helpers';
import { live } from '../helpers';

test('consents and feedback reach the server', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const uid = lit(userId(email));
  const latest = (purpose: string) =>
    `select granted from public.consents where user_id = ${uid} and purpose = '${purpose}' order by created_at desc limit 1`;

  await button(page, 'Settings').click();
  await button(page, 'Privacy and consents').click();
  await page.getByRole('switch', { name: 'Bill forwarding' }).and(live(page)).click();
  await expectSql(latest('email_ingest'), 't');
  await page.getByRole('switch', { name: 'Usage analytics' }).and(live(page)).click();
  await expectSql(latest('analytics'), 't');
  await page.getByRole('switch', { name: 'Usage analytics' }).and(live(page)).click();
  await expectSql(latest('analytics'), 'f');
  await button(page, 'Back', true).click();

  await button(page, 'Send feedback').click();
  await radio(page, /Bug/).click();
  await field(page, /Your message/).fill('The e2e suite says hello');
  await button(page, 'Send feedback', true).last().click();
  await expect(text(page, /Thank you/)).toBeVisible();
  await expectSql(
    `select kind || '|' || message || '|' || platform from public.feedback where user_id = ${uid}`,
    'bug|The e2e suite says hello|web',
  );
});
