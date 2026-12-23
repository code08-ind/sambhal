// Web preview only: the scanner and on-device text reading exist only on phones. Upload works
// through the browser's file picker; a PDF's own words are read, a picture isn't.
export type BillMime = 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
export const billMimes: readonly BillMime[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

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

const unavailable = () => {
  throw new Error('Not available in the web preview');
};

export const scanPages = async (): Promise<string[] | null> => unavailable();
export const pagesToPdf = async (_pages: readonly string[]): Promise<string> => unavailable();

const blobs = new Map<string, Blob>();
/** What picked files hold, for fileInfo, which can't wait */
const contents = new Map<string, Uint8Array>();

export const pickPhoto = (_from: 'camera' | 'library'): Promise<PickedFile | null> =>
  pick(billMimes.filter((m) => m.startsWith('image/')));
export const pickBillFile = (): Promise<PickedFile | null> => pick(billMimes);

async function pick(mimes: readonly BillMime[]): Promise<PickedFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = mimes.join(',');
    input.onchange = async () => {
      const f = input.files?.[0];
      const mime = f ? asBillMime(f.type, f.name) : null;
      if (!f) return resolve(null);
      if (!mime || !mimes.includes(mime)) return reject(new Error('Not a PDF or photo'));
      const uri = URL.createObjectURL(f);
      blobs.set(uri, f);
      contents.set(uri, new Uint8Array(await f.arrayBuffer()));
      resolve({ uri, mime, name: f.name });
    };
    input.click();
  });
}

export async function sendBill(
  url: string,
  headers: Record<string, string>,
  file: Pick<PickedFile, 'uri' | 'mime'>,
): Promise<{ status: number; body: unknown }> {
  const blob = blobs.get(file.uri) ?? (await fetch(file.uri).then((r) => r.blob()));
  const res = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': file.mime },
    body: blob,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

export async function downloadBill(
  url: string,
  headers: Record<string, string>,
  id: string,
  mime: BillMime,
): Promise<PickedFile | 'gone' | 'offline'> {
  try {
    const res = await fetch(url, { headers });
    if (!res.ok) return res.status === 404 || res.status === 413 ? 'gone' : 'offline';
    const blob = await res.blob();
    const uri = URL.createObjectURL(blob);
    blobs.set(uri, blob);
    return { uri, mime, name: id };
  } catch {
    return 'offline';
  }
}

export async function putFile(
  url: string,
  headers: Record<string, string>,
  uri: string,
  onPart: (part: number) => void,
): Promise<number | null> {
  try {
    const body = blobs.get(uri) ?? (await fetch(uri).then((r) => r.blob()));
    const res = await fetch(url, { method: 'PUT', headers, body });
    onPart(1);
    return res.status;
  } catch {
    return null;
  }
}

export async function fetchFile(
  url: string,
  _name: string,
  onPart: (part: number) => void,
): Promise<{ uri: string } | 'gone' | 'offline'> {
  try {
    const res = await fetch(url);
    if (!res.ok) return res.status < 500 ? 'gone' : 'offline';
    const blob = await res.blob();
    const uri = URL.createObjectURL(blob);
    blobs.set(uri, blob);
    onPart(1);
    return { uri };
  } catch {
    return 'offline';
  }
}

export const readImageText = async (_uri: string): Promise<string> => '';

export async function sha256(uri: string): Promise<string> {
  const blob: Blob | undefined = blobs.get(uri) ?? (await fetch(uri).then((r) => r.blob()));
  if (!blob) throw new Error('File not found');
  const data = await blob.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function readBytes(uri: string): Promise<Uint8Array> {
  const blob: Blob | undefined = blobs.get(uri) ?? (await fetch(uri).then((r) => r.blob()));
  if (!blob) throw new Error('File not found');
  return new Uint8Array(await blob.arrayBuffer());
}

export function writeCache(_name: string, data: Uint8Array): string {
  const blob = new Blob([data as BlobPart]);
  const uri = URL.createObjectURL(blob);
  blobs.set(uri, blob);
  return uri;
}

export function dropFile(_uri: string): void {
  // Blobs go with the page
}

export function fileInfo(uri: string): { bytes: number; data: Uint8Array } {
  return { bytes: blobs.get(uri)?.size ?? 0, data: contents.get(uri) ?? new Uint8Array() };
}

export const ownCopy = (file: PickedFile): PickedFile => file;
export const keepFile = (uri: string, _name: string): string => uri;
export const keptFile = (_name: string): string | null => null;
export const deleteKept = (_name: string): void => undefined;
export const deleteKeptFiles = (): void => undefined;
export const deleteMadeFiles = (_olderThanMs?: number): void => undefined;
export const fileExists = (uri: string): boolean => blobs.has(uri);
export async function openFile(uri: string): Promise<void> {
  window.open(uri, '_blank');
}
