// Service history (FR-ITEM-6) and the suggested warranty (FR-ITEM-4) in the app
import {
  addMenu,
  button,
  expect,
  expectRows,
  expectSql,
  field,
  forceSync,
  lit,
  logIn,
  latestCode,
  longDate,
  newUser,
  samplePdf,
  syncUntil,
  tab,
  test,
  text,
  today,
  vaultId,
  ymd,
} from '../helpers';

test('a service record with its receipt reaches the other phone, can be changed and deleted', async ({
  newApp,
  account,
}) => {
  const email = account();
  const page = await newApp();
  await newUser(page, email);

  // The usual warranty is offered, and taken with one press
  await forceSync(page);
  await addMenu(page, /^Type it in/);
  await field(page, /What is it/).fill('LG Washing Machine');
  await field(page, /^Purchase date/).fill(ymd(today())); // needed
  await button(page, 'Use 2 years').click(); // what LG gives on a washing machine
  await button(page, 'Save', true).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]{36}$/);
  await expect(text(page, /Covered until/)).toBeVisible();

  await button(page, /^Service history/).click();
  await expect(text(page, 'No service recorded yet')).toBeVisible();
  await button(page, 'Add service record').click();
  await field(page, 'What was done').fill('Motor replaced');
  await field(page, 'Cost (₹)').fill('1,250.50');
  await field(page, 'Technician / centre').fill('LG Service Centre');
  await field(page, 'Note').fill('Old motor kept');
  await page.getByRole('switch', { name: 'Under warranty' }).click();
  await button(page, 'Attach photo or receipt').click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^Upload/).click();
  await (
    await chooser
  ).setFiles({
    name: 'job sheet.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf('Job sheet 77'),
  });
  await expect(text(page, 'job sheet.pdf attached')).toBeVisible();
  await button(page, 'Save', true).click();

  const record = new RegExp(`^${longDate(today())}, Motor replaced, ₹1,250.50`);
  await expect(button(page, record)).toBeVisible();
  await expect(button(page, /^Document · PDF · 1 page/)).toBeVisible();
  await forceSync(page);
  await expectSql(
    `select s.cost_paise || ' ' || s.provider || ' ' || s.note || ' ' || s.under_warranty || ' ' || d.kind
     from public.service_events s join public.documents d on d.id = s.document_id
     where s.vault_id = ${lit(vaultId(email))}`,
    '125050 LG Service Centre Old motor kept true other',
  );

  const other = await newApp();
  await logIn(other, email, [await latestCode(email)]);
  await button(other, 'Go to Home').click(); // the new phone brings the receipt first
  await tab(other, 'Items').click(); // Home only lists what needs attention
  await syncUntil(other, async () => {
    await other.getByText('LG Washing Machine').first().click({ timeout: 3000 });
    await expect(button(other, /^Service history/)).toBeVisible({ timeout: 3000 });
  });
  await button(other, /^Service history/).click();
  await button(other, record).click();
  await expect(field(other, 'Note')).toHaveValue('Old motor kept');
  await field(other, 'Cost (₹)').fill('');
  await button(other, 'Save', true).click();
  await forceSync(other);
  await expectRows(email, 'service_events', "coalesce(cost_paise::text, 'none')", 'none');

  await button(other, /Motor replaced/).click();
  await button(other, 'Delete record').click();
  await button(other, 'Delete', true).click();
  await expect(text(other, 'No service recorded yet')).toBeVisible();
  await forceSync(other);
  await expectRows(email, 'service_events', 'id', '');
  await expectRows(email, 'documents', 'kind', 'other'); // the receipt stays
});
