import { countPdfPages } from '@sambhal/shared';
import { eq } from 'drizzle-orm';
import { PDFDocument, PDFName } from 'pdf-lib';
import { documents, local_files, outbox } from '@/db/schema';
import { getItem, listItems } from '@/features/items/model';
import { memoryDb } from '@/test/memoryDb';
import { documentsFor, findDocumentBySha } from '../documents';
import { attachToItem, captureFile, captureScan, saveNewItem } from '../draft';
import * as native from '../native';

jest.mock('../native', () => ({
  ...jest.requireActual('../native'),
  scanPages: jest.fn(),
  pickBillFile: jest.fn(),
  pagesToPdf: jest.fn(async () => 'file:///cache/print/scan.pdf'),
  readImageText: jest.fn(async () => ''),
  sha256: jest.fn(async () => 'a'.repeat(64)),
  writeCache: jest.fn((name: string) => `file:///cache/${name}`),
  dropFile: jest.fn(),
  fileInfo: jest.fn(() => ({
    bytes: 140233,
    data: new TextEncoder().encode('%PDF /Type /Pages /Type /Page /Type /Page'),
  })),
  keepFile: jest.fn((_uri: string, name: string) => `file:///docs/bills/${name}`),
}));
const m = jest.mocked(native);

const VAULT = '22222222-2222-4222-8222-222222222222';
const TODAY = '2026-12-05';
let n = 0;
const makeId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

const CROMA = `croma\nGSTIN: 27AAACI5524J1ZK\nDate: 28 Nov 2026\nLG Washing Machine FHM1408BDL\nGrand Total: Rs. 32,990.00`;

beforeEach(() => {
  n = 0;
  jest.clearAllMocks();
  m.readImageText.mockResolvedValue('');
  m.sha256.mockResolvedValue('a'.repeat(64));
});

describe('capture', () => {
  it('scans pages into one PDF and reads them', async () => {
    const db = memoryDb();
    m.scanPages.mockResolvedValue(['file:///p1.jpg', 'file:///p2.jpg']);
    m.readImageText.mockResolvedValue(CROMA);
    const draft = await captureScan(db, VAULT);
    expect(m.pagesToPdf).toHaveBeenCalledWith(['file:///p1.jpg', 'file:///p2.jpg']);
    expect(m.readImageText).toHaveBeenCalledWith('file:///p1.jpg');
    expect(draft).toMatchObject({
      source: 'scan',
      fileUri: 'file:///cache/print/scan.pdf',
      mime: 'application/pdf',
      pages: 2,
      bytes: 140233,
      previewUri: 'file:///p1.jpg',
      read: 'read',
      duplicate: null,
    });
    expect(draft?.fields).toMatchObject({
      store: { value: 'Croma' },
      date: { value: '2026-11-28' },
      total: { value: 3299000 },
      brand: { value: 'LG' },
    });
  });

  it('reads the pictures in a scanned PDF', async () => {
    const pdf = await PDFDocument.create();
    const image = pdf.context.stream(new Uint8Array([0xff, 0xd8]), {
      Subtype: 'Image',
      Width: 1600,
      Filter: 'DCTDecode',
    });
    pdf.addPage().node.setXObject(PDFName.of('Im0'), pdf.context.register(image));
    m.fileInfo.mockReturnValueOnce({ bytes: 900, data: await pdf.save() });
    m.readImageText.mockResolvedValue(CROMA);
    const file = { uri: 'file:///s.pdf', mime: 'application/pdf' as const, name: 's.pdf' };
    const draft = await captureFile(memoryDb(), VAULT, file, 'share');
    expect(m.readImageText).toHaveBeenCalledWith('file:///cache/page-0.jpg');
    expect(m.dropFile).toHaveBeenCalledWith('file:///cache/page-0.jpg');
    expect(draft).toMatchObject({ read: 'read', fields: { total: { value: 3299000 } } });
  });

  it('saves the shop’s GSTIN with the item, and calls a warranty card one', async () => {
    const db = memoryDb();
    m.readImageText.mockResolvedValue('LG Electronics\nWARRANTY CARD');
    const file = { uri: 'file:///w.jpg', mime: 'image/jpeg' as const, name: 'w.jpg' };
    const card = await captureFile(db, VAULT, file, 'upload');
    const id = saveNewItem(
      db,
      card,
      VAULT,
      { name: 'Washer', category: 'appliance', store_gstin: ' 27AAACI5524J1ZK ' },
      null,
      makeId,
    );
    expect(getItem(db, id, TODAY)!.item.store_gstin).toBe('27AAACI5524J1ZK');
    expect(documentsFor(db, { kind: 'item', id })[0]!.kind).toBe('warranty_card');
  });

  it('returns nothing when the scan is cancelled', async () => {
    m.scanPages.mockResolvedValue(null);
    expect(await captureScan(memoryDb(), VAULT)).toBeNull();
  });

  it('marks a photo with no readable text, and a PDF without words', async () => {
    const db = memoryDb();
    const photo = await captureFile(
      db,
      VAULT,
      { uri: 'file:///b.jpg', mime: 'image/jpeg', name: 'b.jpg' },
      'upload',
    );
    expect(photo).toMatchObject({ read: 'nothing', previewUri: 'file:///b.jpg', pages: 1 });
    const pdf = await captureFile(
      db,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'share',
    );
    expect(pdf).toMatchObject({ read: 'skipped', previewUri: null, source: 'share' });
    expect(m.readImageText).toHaveBeenCalledTimes(1);
  });

  it('saves a new item with its bill and warranty, and queues the document for sync', async () => {
    const db = memoryDb();
    m.scanPages.mockResolvedValue(['file:///p1.jpg']);
    const draft = (await captureScan(db, VAULT))!;
    const id = saveNewItem(
      db,
      draft,
      VAULT,
      {
        name: 'LG Washing Machine',
        category: 'appliance',
        store_name: 'Croma',
        purchase_date: '2026-11-28',
      },
      { starts_on: '2026-11-28', ends_on: '2028-11-27' },
      makeId,
    );
    expect(listItems(db, TODAY)[0]).toMatchObject({ id, source: 'scan' });
    expect(getItem(db, id, TODAY)?.lead?.daysLeft).toBe(723);

    const [doc] = documentsFor(db, { kind: 'item', id: id });
    expect(doc).toMatchObject({
      vault_id: VAULT,
      item_id: id,
      kind: 'invoice',
      mime_type: 'application/pdf',
      upload_state: 'pending',
      sha256: 'a'.repeat(64),
      file_key: `v/${VAULT}/d/${doc?.id}.pdf`,
      localUri: `file:///docs/bills/${doc?.id}.pdf`,
    });
    expect(m.keepFile).toHaveBeenCalledWith('file:///cache/print/scan.pdf', `${doc?.id}.pdf`);
    expect(db.select().from(outbox).where(eq(outbox.table_name, 'documents')).all()).toHaveLength(
      1,
    );
    expect(db.select().from(local_files).all()).toHaveLength(1);
  });

  it('finds the same file saved before, with its item', async () => {
    const db = memoryDb();
    const pdf = { uri: 'file:///i.pdf', mime: 'application/pdf' as const, name: 'i.pdf' };
    const first = await captureFile(db, VAULT, pdf, 'upload');
    const id = saveNewItem(
      db,
      first,
      VAULT,
      { name: 'LG Washing Machine', category: 'appliance', store_name: 'Croma' },
      null,
      makeId,
    );
    const again = await captureFile(db, VAULT, pdf, 'share');
    expect(again.duplicate).toMatchObject({
      itemId: id,
      itemName: 'LG Washing Machine',
      store: 'Croma',
    });
    expect(findDocumentBySha(db, 'another-vault', 'a'.repeat(64))).toBeNull();
  });

  it('attaches a file to an existing item', async () => {
    const db = memoryDb();
    const first = await captureFile(
      db,
      VAULT,
      { uri: 'file:///i.pdf', mime: 'application/pdf', name: 'i.pdf' },
      'upload',
    );
    const id = saveNewItem(db, first, VAULT, { name: 'TV', category: 'electronics' }, null, makeId);
    m.sha256.mockResolvedValue('b'.repeat(64));
    const card = await captureFile(
      db,
      VAULT,
      { uri: 'file:///card.jpg', mime: 'image/jpeg', name: 'card.jpg' },
      'upload',
    );
    attachToItem(db, card, VAULT, id, makeId);
    expect(documentsFor(db, { kind: 'item', id: id }).map((d) => d.mime_type)).toEqual([
      'application/pdf',
      'image/jpeg',
    ]);
    expect(db.select().from(documents).all()).toHaveLength(2);
  });
});

describe('countPdfPages', () => {
  const pdf = (s: string) => new TextEncoder().encode(s);
  it('counts page objects, not the page tree', () => {
    expect(countPdfPages(pdf('/Type /Pages /Type /Page /Type/Page /Type /Page'))).toBe(3);
  });
  it('says 1 when it cannot tell', () => {
    expect(countPdfPages(pdf('%PDF-1.7 compressed'))).toBe(1);
  });
});
