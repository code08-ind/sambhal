import {
  button,
  expect,
  expectRows,
  field,
  forceSync,
  newUser,
  samplePdf,
  test,
  text,
} from '../helpers';

test('upload a PDF bill, and the same file again gives the duplicate warning', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  const file = {
    name: 'croma-bill.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf('Croma Invoice 4471'),
  };

  const upload = async () => {
    await button(page, /^Add new bill/).click();
    const chooser = page.waitForEvent('filechooser');
    await button(page, /^Upload/).click();
    await (await chooser).setFiles(file);
  };

  await upload();
  await expect(text(page, 'Check details')).toBeVisible();
  await field(page, 'Item name').fill('Croma Microwave');
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(button(page, /^Invoice · PDF · 1 page/)).toBeVisible();
  await button(page, 'Back', true).click();
  await forceSync(page);
  await expectRows(email, 'items', 'name', 'Croma Microwave');
  await expectRows(email, 'documents', 'mime_type', 'application/pdf');

  // The same file again is the same bill
  await upload();
  await expect(text(page, "You've already saved this bill")).toBeVisible();
  await expect(button(page, 'Open saved item')).toBeVisible();
  await button(page, 'Open saved item').click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(
    text(page, 'Croma Microwave').or(page.getByRole('heading', { name: 'Croma Microwave' })),
  ).toBeVisible();

  // A different file is not a duplicate
  await button(page, 'Back', true).click();
  await button(page, /^Add new bill/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (
    await chooser
  ).setFiles({ ...file, name: 'other.pdf', buffer: samplePdf('Another bill 9912') });
  await expect(text(page, 'other.pdf')).toBeVisible();
  await expect(text(page, "You've already saved this bill")).toHaveCount(0);
});
