import {
  addMenu,
  button,
  expect,
  expectRows,
  field,
  forceSync,
  heading,
  newUser,
  tab,
  test,
  text,
} from '../helpers';

/** Types in an item with the three things the soft duplicate check looks at, and taps Save. */
async function fillAndSave(
  page: Parameters<typeof newUser>[0],
  o: { name: string; store: string; date: string; price: string },
) {
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill(o.name);
  await field(page, 'Store').fill(o.store);
  await field(page, 'Purchase date').fill(o.date);
  await field(page, /^Price/).fill(o.price);
  await button(page, 'Save', true).click();
}

test('a bill with the same shop, date and amount gets a warning that can be saved anyway, opened or discarded', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const bill = { store: 'Croma', date: '2025-03-14', price: '24999' };

  await fillAndSave(page, { name: 'Croma Microwave', ...bill });
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();

  // Same three things, another name: the warning shows, matching the details
  await fillAndSave(page, { name: 'Microwave Oven', ...bill });
  await expect(text(page, 'This bill may already be saved')).toBeVisible();
  await expect(text(page, '3 key details match a saved bill.')).toBeVisible();
  await expect(page).not.toHaveURL(/\/items\/[0-9a-f-]{36}$/);

  // Discard new: nothing is saved
  await button(page, 'Discard new').click();
  await expect(text(page, 'This bill may already be saved')).toBeHidden();
  await expect(tab(page, 'Items')).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave');

  // Open saved item: lands on the first one, still nothing new saved
  await fillAndSave(page, { name: 'Microwave Oven', ...bill });
  await expect(text(page, 'This bill may already be saved')).toBeVisible();
  await button(page, 'Open saved item').click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(heading(page, 'Croma Microwave').first()).toBeVisible();
  await button(page, 'Back', true).click();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave');

  // Same name too: four details match
  await fillAndSave(page, { name: 'Croma Microwave', ...bill });
  await expect(text(page, '4 key details match a saved bill.')).toBeVisible();
  await button(page, 'Discard new').click();

  // Save anyway: both are kept, and the warning does not come back for the saved one
  await fillAndSave(page, { name: 'Microwave Oven', ...bill });
  await expect(text(page, 'This bill may already be saved')).toBeVisible();
  await button(page, 'Save anyway').click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(heading(page, 'Microwave Oven').first()).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave,Microwave Oven');
});

test('a different amount, date or shop gives no warning', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const bill = { store: 'Croma', date: '2025-03-14', price: '24999' };
  await fillAndSave(page, { name: 'Croma Microwave', ...bill });
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();

  for (const [name, change] of [
    ['Other price', { price: '25000' }],
    ['Other day', { date: '2025-03-15' }],
    ['Other shop', { store: 'Reliance' }],
  ] as const) {
    await fillAndSave(page, { name, ...bill, ...change });
    await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
    await expect(text(page, 'This bill may already be saved')).toHaveCount(0);
    await button(page, 'Back', true).click();
  }
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave,Other day,Other price,Other shop');
});
