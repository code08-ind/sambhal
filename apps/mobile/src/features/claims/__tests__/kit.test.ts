// The claim kit: a file that can't go in is counted, not silently lost
import { PDFDocument } from 'pdf-lib';
import { buildKitPdf } from '../native';

const mockFiles = new Map<string, Uint8Array>();
let mockWritten: Uint8Array | null = null;
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    exists = false;
    create() {}
    write(b: Uint8Array) {
      mockWritten = b;
    }
    bytesSync() {
      const b = mockFiles.get(this.uri);
      if (!b) throw new Error('missing');
      return b;
    }
  },
}));
jest.mock('expo-print', () => ({ printToFileAsync: async () => ({ uri: 'cover' }) }));
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: jest.fn(() => {
      throw new Error('damaged');
    }),
  },
}));

it('adds what it can and counts the rest', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const plain = await pdf.save({ useObjectStreams: false });
  mockFiles.set('cover', plain);
  mockFiles.set('bill', plain);
  mockFiles.set('photo', PNG);
  // The same file, said to be encrypted
  const locked = Buffer.from(plain)
    .toString('latin1')
    .replace(/trailer\s*<</, '$&\n/Encrypt 1 0 R');
  mockFiles.set('locked', Buffer.from(locked, 'latin1'));
  const { skipped } = await buildKitPdf(
    '<p>cover</p>',
    [
      { uri: 'bill', mime: 'application/pdf' },
      { uri: 'photo', mime: 'image/png' },
      { uri: 'locked', mime: 'application/pdf' },
      { uri: 'odd', mime: 'image/webp' },
    ],
    'kit',
  );
  expect(skipped).toBe(2);
  expect((await PDFDocument.load(mockWritten!)).getPageCount()).toBe(3);
});
