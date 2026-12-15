import {
  addDays,
  button,
  expect,
  expectRows,
  field,
  forceSync,
  longDate,
  newUser,
  today,
  test,
  text,
  ymd,
} from '../helpers';

test('add a renewal, mark it renewed, undo', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const due = addDays(today(), 10);

  await button(page, /^Add a renewal/).click();
  await field(page, 'Name').fill('Car insurance');
  await field(page, 'Next due date').fill(ymd(due));
  await button(page, 'Save renewal').click();
  await forceSync(page);
  await expectRows(email, 'renewals', 'title', 'Car insurance');
  await expectRows(email, 'renewals', 'due_on', ymd(due));
  await expect(text(page, /Car insurance/)).toBeVisible();
  await expect(text(page, /Due in 10 days/)).toBeVisible();

  await button(page, 'Mark as renewed').click();
  await button(page, 'Save', true).last().click();
  await expect(text(page, /Renewed\. Next due/)).toBeVisible();
  await expect(
    text(
      page,
      `Renews on ${longDate(new Date(due.getFullYear() + 1, due.getMonth(), due.getDate()))}`,
    ),
  ).toBeVisible();
  await expect(text(page, /^Renewed \d/)).toBeVisible(); // in History
  await forceSync(page);
  await expectRows(
    email,
    'renewals',
    'due_on',
    ymd(new Date(due.getFullYear() + 1, due.getMonth(), due.getDate())),
  );

  // Undo puts the old due date back
  await button(page, 'Undo').click();
  await expect(text(page, `Renews on ${longDate(due)}`)).toBeVisible();
  await expect(text(page, 'Not renewed in Sambhal yet.')).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'renewals', 'due_on', ymd(due));
});
