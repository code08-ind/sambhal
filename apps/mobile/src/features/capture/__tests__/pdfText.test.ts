import { readBill } from '@sambhal/shared';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { pdfPictures, readPdfText } from '../pdfText';

async function bill(): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  const put = (text: string, x: number, y: number) => page.drawText(text, { x, y, size: 10, font });
  // Written out of order, the amounts apart from their names, as invoice programs do
  put('32,990.00', 400, 600);
  put('Croma', 40, 800);
  put('Grand Total', 40, 600.5);
  put('Invoice Date: 28 Nov 2026', 40, 780);
  put('LG Washing Machine (FHM1408BDL)', 40, 640);
  put('27,957.62', 400, 640);
  return doc;
}

/** A page with these drawing instructions; `font` is the inside of its font */
async function raw(content: string, font: (doc: PDFDocument) => Record<string, unknown>) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const ref = doc.context.register(doc.context.obj(font(doc) as never));
  page.node.setFontDictionary(PDFName.of('F1'), ref);
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(content)));
  return readPdfText(await doc.save());
}

it('puts a shop’s own invoice back into lines, and the bill reader finds its fields', async () => {
  const text = await readPdfText(await (await bill()).save());
  expect(text.split('\n')).toEqual([
    'Croma',
    'Invoice Date: 28 Nov 2026',
    'LG Washing Machine (FHM1408BDL)  27,957.62',
    'Grand Total  32,990.00',
  ]);
  expect(readBill(text)).toMatchObject({
    store: { value: 'Croma' },
    date: { value: '2026-11-28', confidence: 'high' },
    total: { value: 3299000, confidence: 'high' },
  });
});

it('reads fonts with their own codes, as browsers write them', async () => {
  const text = await raw('BT /F1 12 Tf 40 700 Td [<0001> -50 <0002> <0003>] TJ ET', (doc) => ({
    Type: 'Font',
    Subtype: 'Type0',
    Encoding: 'Identity-H',
    ToUnicode: doc.context.register(
      doc.context.flateStream(
        '1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfchar <0001> <20B9> endbfchar 1 beginbfrange <0002> <0009> <0034> endbfrange',
      ),
    ),
  }));
  expect(text).toBe('₹45');
});

it('understands escapes, a jump to the next column, and a picture inside the page', async () => {
  const text = await raw(
    'BI /W 1 /H 1 ID (Tj \x01) EI BT /F1 10 Tf 40 700 Td [(Total \\(Rs\\)) -9000 (1,4\\0719)] TJ ET',
    () => ({ Type: 'Font', Subtype: 'TrueType' }),
  );
  expect(text).toBe('Total (Rs)  1,499');
});

it('takes the pages of a scanned PDF as pictures, and leaves out logos', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  const jpeg = (width: number, byte: number) =>
    doc.context.register(
      doc.context.stream(new Uint8Array([0xff, 0xd8, byte]), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: width,
        Height: 800,
        Filter: 'DCTDecode',
      }),
    );
  page.node.setXObject(PDFName.of('Logo'), jpeg(80, 1));
  page.node.setXObject(PDFName.of('Page'), jpeg(1600, 2));
  const found = await pdfPictures(await doc.save());
  expect(found.map((b) => [...b])).toEqual([[0xff, 0xd8, 2]]);
  expect(await pdfPictures(new TextEncoder().encode('%PDF nothing'))).toEqual([]);
});

it('gives nothing for a scan, a damaged file or one with a password', async () => {
  const scan = await PDFDocument.create();
  scan.addPage();
  expect(await readPdfText(await scan.save())).toBe('');
  expect(await readPdfText(new TextEncoder().encode('%PDF nothing'))).toBe('');
  const locked = await bill();
  locked.context.trailerInfo.Encrypt = locked.context.obj({
    Filter: 'Standard',
    O: PDFString.of('x'),
  });
  expect(await readPdfText(await locked.save({ useObjectStreams: false }))).toBe('');
});
