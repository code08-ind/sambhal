import {
  addItem,
  button,
  expect,
  field,
  forceSync,
  heading,
  logIn,
  newUser,
  tab,
  test,
} from '../helpers';

test("the same account in two browsers sees the other one's change", async ({
  newApp,
  account,
}) => {
  const email = account();
  const a = await newApp();
  await newUser(a, email);
  const b = await newApp();
  await logIn(b, email);

  // A adds an item; B gets it
  await addItem(a, { name: 'Sync Geyser', years: 2 });
  await button(a, 'Back', true).click();
  await forceSync(a);
  await tab(b, 'Items').click();
  await expect(async () => {
    await forceSync(b);
    await expect(button(b, /^Sync Geyser/)).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 45_000 });

  // B renames it; A sees the new name
  await button(b, /^Sync Geyser/).click();
  await button(b, 'More').click();
  await button(b, /^Edit details/).click();
  await field(b, /^Name/).fill('Sync Geyser Pro');
  await button(b, 'Save', true).click();
  await expect(heading(b, 'Sync Geyser Pro').first()).toBeVisible();
  await forceSync(b);
  await tab(a, 'Items').click();
  await expect(async () => {
    await forceSync(a);
    await expect(button(a, /^Sync Geyser Pro/)).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 45_000 });

  // A deletes it; B no longer has it
  await button(a, /^Sync Geyser Pro/).click();
  await button(a, 'More').click();
  await button(a, /^Delete item/).click();
  await button(a, 'Delete', true).last().click();
  await forceSync(a);
  await button(b, 'Back', true).click();
  await expect(async () => {
    await forceSync(b);
    await expect(button(b, /^Sync Geyser/)).toHaveCount(0, { timeout: 3_000 });
  }).toPass({ timeout: 45_000 });
});
