// Web preview only: downloads instead of the share sheet
import { zipWriter } from '@/lib/zip';

function download(data: BlobPart | BlobPart[], type: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(Array.isArray(data) ? data : [data], { type }));
  a.download = name;
  a.click();
}

export async function shareCsv(csv: string, name: string): Promise<void> {
  download(csv, 'text/csv', `${name}.csv`);
}

export async function sharePdfHtml(html: string, name: string): Promise<void> {
  download(html, 'text/html', `${name}.html`);
}

export async function shareZip(
  csv: string,
  files: readonly { path: string; uri: string }[],
  name: string,
): Promise<void> {
  const parts: BlobPart[] = [];
  const zip = zipWriter((part) => parts.push(part as BlobPart));
  zip.add(`${name}.csv`, new TextEncoder().encode(csv));
  for (const x of files) zip.add(x.path, new Uint8Array(await (await fetch(x.uri)).arrayBuffer()));
  zip.end();
  download(parts, 'application/zip', `${name}.zip`);
}
