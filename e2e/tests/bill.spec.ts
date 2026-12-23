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
  today,
  ymd,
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
  await field(page, /^Purchase date/).fill(ymd(today())); // needed, and not on the bill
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

test('everything on a bill is read, and the other things on it can be added too', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);
  await button(page, /^Add new bill/).click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (
    await chooser
  ).setFiles({
    name: 'fridge.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf('Croma', [
      ['Order Date: 20/11/2025', 'Invoice Date: 22/11/2025'],
      ['Item Description', 'Qty', 'Amount'],
      ['LG Double Door Refrigerator GL-S292RDSX', '1', '30,000.00'],
      ['Serial No: 411PRXY0A123'],
      ['Usha Table Fan', '1', '2,000.00'],
      ['Warranty 1 year, compressor 10 years'],
      ['Grand Total', '', '32,000.00'],
    ]),
  });
  await expect(text(page, 'Check details')).toBeVisible();
  await expect(field(page, 'Item name')).toHaveValue(/LG Double Door Refrigerator/);
  await expect(field(page, 'Price (₹)')).toHaveValue('30,000');
  await expect(field(page, 'Model')).toHaveValue('GL-S292RDSX');
  await expect(field(page, 'Serial')).toHaveValue('411PRXY0A123');
  await expect(field(page, /^Purchase date/)).toHaveValue('2025-11-22');
  await expect(text(page, 'Your bill says 1 year. Please check.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Usha Table Fan, ₹2,000' }).click();
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await button(page, 'Back', true).click();
  await forceSync(page);
  await expectRows(email, 'items', 'serial_no', '411PRXY0A123');
  await expectRows(
    email,
    'items',
    'name',
    'LG Double Door Refrigerator GL-S292RDSX,Usha Table Fan',
  );
});
