import { button, expect, expectRows, field, forceSync, newUser, test, text } from '../helpers';

/** A one-page PDF with some text on it, made here so the test needs no fixture file. */
function samplePdf(label: string): Buffer {
  const stream = `BT /F1 18 Tf 40 700 Td (${label}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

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
