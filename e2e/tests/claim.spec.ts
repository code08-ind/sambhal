import { addItem, button, expect, field, live, newUser, test, text } from '../helpers';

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

// App defect found by the Phase 3 end-of-phase run: items in the "Other" category (the default when the
// name isn't recognised, e.g. "Study Lamp") show "Other" twice on the claim screen, and React logs
// "two children with the same key: otherFault". claim.fault.other in packages/shared/i18n/en.json
// already has otherFault, and apps/mobile/src/features/claims/ClaimScreen.tsx:413 adds it again.
test.fixme('claim screen for an item in the Other category lists "Other" once', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  await addItem(page, { name: 'Study Lamp', years: 1 });
  await button(page, 'Claim warranty').click();
  await expect(text(page, /Step 1 of 3/)).toBeVisible();
  await expect(page.getByText('Other', { exact: true }).and(live(page))).toHaveCount(1);
});
