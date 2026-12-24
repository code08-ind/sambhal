// Everything capture asks of the phone: scanner, file picker, PDF building, text reading, hashing,
// and the app's own file store. Kept in one module so tests can replace it.
import { FILE_MS, within } from '@/lib/limits';
import { readBill, rowsOf } from '@sambhal/shared';
import { recognizeText } from '@infinitered/react-native-mlkit-text-recognition';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { Directory, File, Paths, UploadType } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { printToFileAsync } from 'expo-print';
import DocumentScanner, {
  ResponseType,
  ScanDocumentResponseStatus,
} from 'react-native-document-scanner-plugin';

export type BillMime = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
export const billMimes: readonly BillMime[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

/** A picked or shared file, before it is kept */
export interface PickedFile {
  uri: string;
  mime: BillMime;
  name: string;
}

export const asBillMime = (mime: string | null | undefined, name = ''): BillMime | null => {
  const m = (mime ?? '').toLowerCase();
  if ((billMimes as readonly string[]).includes(m)) return m as BillMime;
  if (m === 'image/jpg') return 'image/jpeg';
  const ext = name.toLowerCase().split('.').pop();
  return ext === 'pdf'
    ? 'application/pdf'
    : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : null;
};

/** Opens the phone's document scanner (edge detection, several pages). Page images, or null if cancelled. */
export async function scanPages(): Promise<string[] | null> {
  const res = await DocumentScanner.scanDocument({
    maxNumDocuments: 10,
    croppedImageQuality: 90,
    responseType: ResponseType.ImageFilePath,
  });
  if (res.status === ScanDocumentResponseStatus.Cancel || !res.scannedImages?.length) return null;
  return res.scannedImages.map((p) => (p.startsWith('file://') ? p : `file://${p}`));
}

/** The phone's file picker, for a PDF or a photo (FR-CAP-2). Null if cancelled. */
export async function pickBillFile(): Promise<PickedFile | null> {
  const res = await File.pickFileAsync({ mimeTypes: [...billMimes] });
  if (res.canceled) return null;
  const file = res.result;
  const mime = asBillMime(file.type, file.name);
  if (!mime) throw new Error('Not a PDF or photo'); // says so on the Add sheet
  return { uri: file.uri, mime, name: file.name };
}

/** The long side of an item's photo: enough for the screen, small to back up */
const PHOTO_SIZE = 1200;

/**
 * A photo of the thing itself, taken now or from the gallery. Null if cancelled. Always written again
 * as a smaller JPEG, which also leaves out where it was taken (the camera's location data).
 */
export async function pickPhoto(from: 'camera' | 'library'): Promise<PickedFile | null> {
  if (from === 'camera' && !(await requestCameraPermissionsAsync()).granted)
    throw new Error('Camera not allowed');
  const res =
    from === 'camera'
      ? await launchCameraAsync({ mediaTypes: ['images'] })
      : await launchImageLibraryAsync({ mediaTypes: ['images'] });
  const photo = res.canceled ? null : res.assets[0];
  if (!photo) return null;
  const work = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > PHOTO_SIZE)
    work.resize(photo.width >= photo.height ? { width: PHOTO_SIZE } : { height: PHOTO_SIZE });
  const out = await (
    await work.renderAsync()
  ).saveAsync({
    compress: 0.7,
    format: SaveFormat.JPEG,
  });
  return { uri: out.uri, mime: 'image/jpeg', name: 'photo.jpg' };
}

// A4 at 72 dpi, the size expo-print works in
const A4 = { width: 595, height: 842 };

/** Joins scanned pages into one PDF (FR-CAP-1): each page shrunk to 1600 px and fitted to A4 */
export async function pagesToPdf(pages: readonly string[]): Promise<string> {
  const images: string[] = [];
  for (const uri of pages) {
    const ref = await ImageManipulator.manipulate(uri).resize({ width: 1600 }).renderAsync();
    const out = await ref.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
    images.push(`data:image/jpeg;base64,${out.base64 ?? ''}`);
  }
  const html = `<html><head><style>@page{margin:0}body{margin:0}
div{width:${A4.width}px;height:${A4.height}px;display:flex;align-items:center;justify-content:center;page-break-after:always}
img{max-width:100%;max-height:100%}</style></head><body>${images.map((src) => `<div><img src="${src}"/></div>`).join('')}</body></html>`;
  const { uri } = await printToFileAsync({
    html,
    ...A4,
    margins: { left: 0, right: 0, top: 0, bottom: 0 },
  });
  return uri;
}

/** Text on an image, read on the phone (FR-CAP-4). Empty when nothing could be read. */
export async function readImageText(uri: string): Promise<string> {
  let best = { text: '', found: 0 };
  try {
    const first = await textOf(uri);
    best = { text: first, found: foundIn(first) };
    // Few of its details found: the bill may lie on its side or upside down
    for (const turn of best.found < 3 ? [90, 270, 180] : []) {
      const turned = await ImageManipulator.manipulate(uri).rotate(turn).renderAsync();
      const { uri: file } = await turned.saveAsync({ compress: 0.9, format: SaveFormat.JPEG });
      const text = await textOf(file);
      dropFile(file);
      if (foundIn(text) > best.found) best = { text, found: foundIn(text) };
      if (best.found >= 3) break;
    }
  } catch {
    // What was read before it went wrong
  }
  return best.text;
}

async function textOf(uri: string): Promise<string> {
  const read = await recognizeText(uri);
  return rowsOf(read.blocks.flatMap((b) => b.lines)) || read.text;
}
/** How many of the details that tell a bill from noise are in the text */
const foundIn = (text: string): number => {
  const { date, total, gstin, brand, serial } = readBill(text);
  return [date, total, gstin, brand, serial].filter(Boolean).length;
};

/** Sends a bill's file as the request's body (AI reading). Throws when offline. */
export async function sendBill(
  url: string,
  headers: Record<string, string>,
  file: Pick<PickedFile, 'uri' | 'mime'>,
): Promise<{ status: number; body: unknown }> {
  // React Native's own fetch turns bytes into text on the way; Expo's sends them as they are
  const res = await within(
    FILE_MS,
    expoFetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': file.mime },
      body: await new File(file.uri).bytes(),
    }),
  );
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** Fetches a forwarded bill's file. 'gone': no longer kept (404); 'offline': anything else. */
export async function downloadBill(
  url: string,
  headers: Record<string, string>,
  id: string,
  mime: BillMime,
): Promise<PickedFile | 'gone' | 'offline'> {
  const name = `${id}.${mime === 'application/pdf' ? 'pdf' : mime.slice('image/'.length)}`;
  try {
    const file = await within(
      FILE_MS,
      File.downloadFileAsync(url, new File(Paths.cache, name), {
        headers,
        idempotent: true,
      }),
    );
    return { uri: file.uri, mime, name };
  } catch (e) {
    // The status is only in the message (expo-file-system, UnableToDownload)
    return e instanceof Error && /\b(404|413)\b/.test(e.message) ? 'gone' : 'offline';
  }
}

/**
 * Puts a kept file into the storage (file backup). The answer's status, or null when there was none
 * (offline). `onPart` hears how much has gone, 0 to 1.
 */
export async function putFile(
  url: string,
  headers: Record<string, string>,
  uri: string,
  onPart: (part: number) => void,
): Promise<number | null> {
  try {
    const res = await within(
      FILE_MS,
      new File(uri).upload(url, {
        httpMethod: 'PUT',
        uploadType: UploadType.BINARY_CONTENT,
        headers,
        onProgress: ({ bytesSent, totalBytes }) => totalBytes > 0 && onPart(bytesSent / totalBytes),
      }),
    );
    return res.status;
  } catch {
    return null;
  }
}

/** Fetches a backed-up file into the phone's cache. 'gone': storage refused it; 'offline': no answer. */
export async function fetchFile(
  url: string,
  name: string,
  onPart: (part: number) => void,
): Promise<{ uri: string } | 'gone' | 'offline'> {
  try {
    const file = await within(
      FILE_MS,
      File.downloadFileAsync(url, new File(Paths.cache, name), {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) =>
          totalBytes > 0 && onPart(bytesWritten / totalBytes),
      }),
    );
    return { uri: file.uri };
  } catch (e) {
    // The status is only in the message, as in downloadBill
    return e instanceof Error && /\b4\d\d\b/.test(e.message) ? 'gone' : 'offline';
  }
}

export async function sha256(uri: string): Promise<string> {
  return (await new File(uri).digest('SHA-256')).toLowerCase();
}

/** A file's bytes (extra-private bills are encrypted and decrypted in memory, up to 20 MB) */
export async function readBytes(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

/** A copy of a shared file in the cache: the phone deletes the one that was shared once it is taken in */
export function ownCopy(file: PickedFile): PickedFile {
  const ext = file.mime === 'application/pdf' ? 'pdf' : file.mime.slice('image/'.length);
  const copy = new File(Paths.cache, `shared-${Date.now()}.${ext}`);
  new File(file.uri).copySync(copy);
  return { ...file, uri: copy.uri };
}

/** Writes bytes to a file in the cache, replacing one of the same name. Returns its URI. */
export function writeCache(name: string, data: Uint8Array): string {
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(data);
  return f.uri;
}

/** Removes a file the app made for a moment (an opened private bill, before it is kept) */
export function dropFile(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // The cache is cleared by the phone in time
  }
}

export function fileInfo(uri: string): { bytes: number; data: Uint8Array } {
  const f = new File(uri);
  return { bytes: f.size, data: f.bytesSync() };
}

const billsDir = () => {
  const dir = new Directory(Paths.document, 'bills');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** Copies a file into the app's own storage (kept until it is backed up and beyond). Returns its URI. */
export function keepFile(uri: string, name: string): string {
  const dest = new File(billsDir(), name);
  if (dest.exists) dest.delete();
  new File(uri).copySync(dest);
  return dest.uri;
}

/** Where a kept file is now. The folder's address changes when iOS updates the app, so ask each time. */
export function keptFile(name: string): string | null {
  try {
    const f = new File(Paths.document, 'bills', name);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

/** On signing out: a bill the backup has needn't stay on this phone */
export function deleteKept(name: string): void {
  try {
    const f = new File(Paths.document, 'bills', name);
    if (f.exists) f.delete();
  } catch {
    // Stays, as before file backup; only its own document leads to it
  }
}

/** On deleting the account: every bill, and files made from them (claim kits, exports, downloads) */
export function deleteKeptFiles(): void {
  try {
    const bills = new Directory(Paths.document, 'bills');
    if (bills.exists) bills.delete();
  } catch {
    // Nothing more can be done from here; the phone clears the rest with the app
  }
  deleteMadeFiles();
}

/**
 * Files made from bills to be shared (claim kits, exports, downloads). They are readable, whatever was
 * extra private, so they go on signing out, and at the start of the app once an older app must be done
 * with them.
 */
export function deleteMadeFiles(olderThanMs = 0): void {
  try {
    for (const f of new Directory(Paths.cache).list()) {
      if (!(f instanceof File) || !/\.(pdf|csv|zip|html|jpe?g|png|webp)$/i.test(f.name)) continue;
      if (!olderThanMs || Date.now() - (f.lastModified ?? 0) > olderThanMs) f.delete();
    }
  } catch {
    // Tried again next time
  }
}

export function fileExists(uri: string): boolean {
  return new File(uri).exists;
}

/** Opens a kept file in the phone's viewer (Quick Look on iOS, a viewer app on Android) */
export async function openFile(uri: string): Promise<void> {
  await new File(uri).preview();
}
