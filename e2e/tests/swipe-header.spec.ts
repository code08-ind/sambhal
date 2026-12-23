// The quick actions behind a card, and the title that shrinks (06_DESIGN_DOC.md 5.1 and 5.10)
import { addItem, button, expect, heading, newUser, tab, test, text } from '../helpers';
import type { Locator, Page } from '@playwright/test';

async function swipeLeft(page: Page, card: Locator) {
  const box = (await card.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 30, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, y, { steps: 6 });
  await page.waitForTimeout(150); // a finger isn't as fast as the test
  await page.mouse.move(box.x + 20, y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(600);
}

test('swiping an item shows Edit and Archive; Undo brings it back', async ({ newApp, account }) => {
  const page = await newApp();
  await newUser(page, account());
  await addItem(page, { name: 'Old Mixer' });
  await button(page, 'Back', true).click();
  await tab(page, 'Items').click();
  const card = button(page, /^Old Mixer/);
  await swipeLeft(page, card);
  // Only a shortcut, so it is hidden from screen readers
  await page.getByRole('button', { name: 'Archive', includeHidden: true }).click();
  await expect(text(page, 'Old Mixer archived. Its reminders are off.')).toBeVisible();
  await expect(card).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(card).toBeVisible();
});

test('the title shrinks as the page is scrolled, with its buttons in reach', async ({
  newApp,
  account,
}) => {
  const page = await newApp({ viewport: { width: 360, height: 560 } });
  await newUser(page, account());
  const search = button(page, 'Search');
  await expect(search).toBeVisible();
  const title = heading(page, /Asha/);
  const tall = (await title.boundingBox())!.height;
  await page.mouse.move(180, 300);
  // Again until it moves: the logo shown after logging in is over the page at first
  await expect(async () => {
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(300);
    expect((await title.boundingBox())!.height).toBeLessThan(tall * 0.85);
  }).toPass();
  await search.click();
  await expect(page).toHaveURL(/search/);
});
