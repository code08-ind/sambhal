// Resale handover PDF (FR-SHR-2). On the web preview the "PDF" opens as a page in a new tab.
import { addItem, button, expect, live, newUser, test, text } from '../helpers';

test('makes a handover PDF from Item actions, then marks the item sold', async ({
  newApp,
  account,
}) => {
  const page = await newApp();
  await newUser(page, account());
  await addItem(page, { name: 'Sony Bravia TV', years: 2, store: 'Reliance Digital' });
  await button(page, 'More').click();
  await button(page, 'Share resale PDF').click();
  await expect(text(page, 'Handover summary')).toBeVisible();
  await expect(text(page, /^2 years left$/)).toBeVisible();
  await expect(text(page, /Name & address hidden/)).toBeVisible();
  await expect(button(page, 'See the PDF')).toBeVisible();
  const saved = page.waitForEvent('download');
  await button(page, 'Download').click();
  expect((await saved).suggestedFilename()).toContain('Handover Sony Bravia TV');
  await expect(text(page, 'PDF saved.')).toBeVisible();
  await button(page, 'Mark as sold', true).click();
  await expect(page.getByText(/Marked as Sold on/).and(live(page))).toBeVisible();
});
