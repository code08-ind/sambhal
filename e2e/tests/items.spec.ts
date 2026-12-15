import {
  addItem,
  button,
  expect,
  expectRows,
  forceSync,
  heading,
  longDate,
  newUser,
  radio,
  tab,
  test,
  text,
  twoYearPurchase,
  field,
  live,
} from '../helpers';

test('a typed-in 2-year warranty shows right everywhere', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const { bought, ends, daysLeft } = twoYearPurchase(20);
  await addItem(page, { name: 'LG Fridge', years: 2, bought, store: 'Croma' });

  // Item detail
  await expect(text(page, `Covered until ${longDate(ends)}`)).toBeVisible();
  await expect(
    button(page, new RegExp(`Warranty: ${daysLeft} days left, until ${longDate(ends)}`)),
  ).toBeVisible();
  await button(page, 'Back', true).click();

  // Home
  await expect(button(page, `LG Fridge warranty ends in ${daysLeft} days`)).toBeVisible();
  await expect(button(page, /^Expiring soon: 1/)).toBeVisible();

  // Items
  await tab(page, 'Items').click();
  await expect(
    button(page, `LG Fridge, Croma · ${longDate(bought)}, ${daysLeft} days left`),
  ).toBeVisible();

  // Calendar (list view shows the end date)
  await tab(page, 'Calendar').click();
  await radio(page, 'List').click();
  await expect(
    button(page, `LG Fridge warranty ends, Croma · ${daysLeft} days left, ${longDate(ends)}`),
  ).toBeVisible();

  // Search
  await button(page, 'Search').click();
  await page.getByRole('textbox').and(live(page)).first().fill('fridge');
  await expect(
    button(page, `LG Fridge, Croma · ${longDate(bought)}, ${daysLeft} days left`),
  ).toBeVisible();

  // The server has the same end date
  await forceSync(page);
  await expectRows(
    email,
    'coverages',
    'ends_on',
    `${ends.getFullYear()}-${String(ends.getMonth() + 1).padStart(2, '0')}-${String(ends.getDate()).padStart(2, '0')}`,
  );
});

test('edit, archive and delete an item', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'Philips Mixer', years: 1 });

  // Edit
  await button(page, 'More').click();
  await button(page, /^Edit details/).click();
  await field(page, /^Name/).fill('Philips Mixer Grinder');
  await button(page, 'Save', true).click();
  await expect(heading(page, 'Philips Mixer Grinder').first()).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Philips Mixer Grinder');

  // Archive: hidden from the list, kept on the server
  await button(page, 'More').click();
  await button(page, /^Archive/).click();
  await expect(text(page, /^Archived on/)).toBeVisible();
  await button(page, 'Back', true).click();
  await tab(page, 'Items').click();
  await expect(button(page, /^Philips Mixer Grinder/)).toHaveCount(0);
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Philips Mixer Grinder', 'archived_at is not null');

  // Bring it back, then delete it for good
  await button(page, /^Show/).click();
  await button(page, /^Philips Mixer Grinder/).click();
  await button(page, 'More').click();
  await button(page, /^Unarchive/).click();
  await button(page, 'More').click();
  await button(page, /^Delete item/).click();
  await button(page, 'Delete', true).last().click();
  await expect(tab(page, 'Items')).toBeVisible();
  await expect(button(page, /^Philips Mixer Grinder/)).toHaveCount(0);
  await forceSync(page);
  await expectRows(email, 'items', 'name', '');
});
