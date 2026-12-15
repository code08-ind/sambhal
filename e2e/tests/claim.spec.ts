import { addItem, button, expect, field, newUser, test, text } from '../helpers';

test('claim flow up to the sent screen', async ({ newApp, account, allowError }) => {
  // The claim kit opens whatsapp://send, which is right on a phone but has no handler in a browser
  allowError(/Failed to launch 'whatsapp:'/);
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await addItem(page, { name: 'LG Washing Machine', years: 2 });
  await button(page, 'Claim warranty').click();
  await expect(text(page, /Step 1 of 3/)).toBeVisible();
  await field(page, 'Describe in a few words').fill("Drum doesn't start after filling water");
  await button(page, 'Next').click();
  await expect(text(page, /Step 2 of 3/)).toBeVisible();
  await expect(text(page, "Drum doesn't start after filling water")).toBeVisible();
  await button(page, 'Next').click();
  await expect(text(page, 'Claim kit ready')).toBeVisible();
  await button(page, 'WhatsApp').click();
  await button(page, /^Add follow-up reminder/).click();
  await expect(text(page, /We'll remind you on/)).toBeVisible();
  await button(page, 'Done').click();
  await expect(text(page, 'Claim kit sent')).toBeVisible();
  await expect(text(page, /Technician visited/)).toBeVisible();
});
