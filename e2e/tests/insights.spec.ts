// Insights (FR-ORG-4), from Settings
import {
  button,
  expect,
  forceSync,
  lit,
  newUser,
  radio,
  sql,
  syncUntil,
  test,
  text,
  today,
  vaultId,
} from '../helpers';

test('adds up spending by category, year and store', async ({ newApp, account }) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await forceSync(page);
  const y = today().getFullYear();
  const vault = lit(vaultId(email));
  sql(`insert into public.items (vault_id, name, category, store_name, purchase_date, price_paise) values
    (${vault}, 'Fridge', 'appliance', 'Croma', '${y}-01-05', 4000000),
    (${vault}, 'AC', 'appliance', 'croma', '${y - 1}-06-05', 12500000),
    (${vault}, 'Laptop', 'electronics', 'Amazon', '${y - 2}-06-05', 6000000),
    (${vault}, 'Sofa', 'furniture', 'Pepperfry', '${y - 6}-06-05', 2500000),
    (${vault}, 'Phone', 'gadget', null, null, 1999900),
    (${vault}, 'Lamp', 'other', null, null, null)`);
  await button(page, 'Settings').click();
  await button(page, 'Insights').click();
  await syncUntil(page, () => expect(text(page, '₹2,69,999')).toBeVisible({ timeout: 3000 }));
  await expect(text(page, 'on 5 things')).toBeVisible();
  await expect(page.getByLabel('Appliances, ₹1,65,000')).toBeVisible();
  await expect(page.getByLabel(`${y - 3}, ₹0`)).toBeVisible();
  await expect(text(page, new RegExp(`Before ${y - 3}: ₹25,000`))).toBeVisible();
  await expect(page.getByLabel('Croma, ₹1,65,000')).toBeVisible();
  await radio(page, 'This year').click();
  await expect(text(page, 'on 1 thing', true)).toBeVisible();
});
