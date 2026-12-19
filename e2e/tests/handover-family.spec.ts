// The handover PDF for a family item, and insights after something is sold (FR-SHR-2, FR-ORG-4)
import {
  addItemTo,
  button,
  createFamily,
  expect,
  expectRows,
  field,
  forceSync,
  newUser,
  syncUntil,
  test,
  text,
} from '../helpers';

test('handover of a family item: hiding the price also hides what the service cost', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await createFamily(page, 'Garg family');
  await addItemTo(page, {
    name: 'Daikin AC',
    vault: 'Garg family',
    years: 2,
    store: 'Croma',
    price: '42,500',
  });
  await button(page, /^Service history/).click();
  await button(page, 'Add service record').click();
  await field(page, 'What was done').fill('Gas refilled');
  await field(page, 'Cost (₹)').fill('1,750');
  await field(page, 'Technician / centre').fill('Daikin Care');
  await button(page, 'Save', true).click();
  await expect(button(page, /, Gas refilled, ₹1,750/)).toBeVisible();
  await button(page, 'Back', true).click();

  await button(page, 'More').click();
  await button(page, 'Share resale PDF').click();
  await expect(text(page, 'Handover summary')).toBeVisible();
  await expect(text(page, '₹42,500', true)).toBeVisible();
  await expect(text(page, /Gas refilled/)).toBeVisible();
  await expect(text(page, /Daikin Care.*₹1,750/)).toBeVisible();
  // Nothing about the family or the owner is on the page
  await expect(text(page, /Garg family/)).toBeHidden();

  // Hiding the price hides the service costs too, but not what was done
  await page.getByRole('switch', { name: 'Hide price paid' }).click();
  await expect(text(page, '₹42,500', true)).toBeHidden();
  await expect(text(page, /Gas refilled/)).toBeVisible();
  await expect(text(page, /₹1,750/)).toBeHidden();
  await expect(text(page, /Daikin Care/)).toBeVisible();

  // With the history left out, the records go as well
  await page.getByRole('switch', { name: 'Include service history' }).click();
  await expect(text(page, /Gas refilled/)).toBeHidden();
  await expect(text(page, /Daikin Care/)).toBeHidden();
});

test('insights still count what was sold, and say so', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItemTo(page, { name: 'Sony Speaker', years: 2, price: '10,000' });
  await button(page, 'Back', true).click();
  await addItemTo(page, { name: 'Old Camera', years: 2, price: '5,000' });
  await button(page, 'More').click();
  await button(page, /^Mark as sold/).click();
  await expect(text(page, /Marked as Sold on/)).toBeVisible();
  await forceSync(page);
  await expectRows(email, 'items', "name || ' ' || status", 'Old Camera sold,Sony Speaker active');

  await button(page, 'Back', true).click();
  await button(page, 'Settings').click();
  await button(page, 'Insights').click();
  await syncUntil(page, () => expect(text(page, '₹15,000')).toBeVisible({ timeout: 3000 }));
  await expect(text(page, 'on 2 things')).toBeVisible();
  await expect(text(page, /Includes things you sold/)).toBeVisible();
  // The money counts what was sold, but coverage is about what is still owned
  await expect(text(page, '1 of 1 thing is covered today.', true)).toBeVisible();
});
