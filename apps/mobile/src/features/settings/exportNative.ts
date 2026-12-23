// Saving and sharing an export on the phone
import { File, FileMode, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { buildKitPdf, sharePdf } from '@/features/claims/native';
import { zipWriter } from '@/lib/zip';

export async function shareCsv(csv: string, name: string): Promise<void> {
  const f = new File(Paths.cache, `${name}.csv`);
  if (f.exists) f.delete();
  f.create();
  f.write(csv);
  await shareAsync(f.uri, {
    mimeType: 'text/csv',
    dialogTitle: name,
    UTI: 'public.comma-separated-values-text',
  });
}

export async function sharePdfHtml(html: string, name: string): Promise<void> {
  await sharePdf((await buildKitPdf(html, [], name)).uri, name);
}

/** The spreadsheet and the files in one ZIP. One file at a time is in memory. */
export async function shareZip(
  csv: string,
  files: readonly { path: string; uri: string }[],
  name: string,
): Promise<void> {
  const f = new File(Paths.cache, `${name}.zip`);
  if (f.exists) f.delete();
  f.create();
  const handle = f.open(FileMode.WriteOnly);
  try {
    const zip = zipWriter((part) => handle.writeBytesSync(part));
    zip.add(`${name}.csv`, new TextEncoder().encode(csv));
    for (const x of files) zip.add(x.path, await new File(x.uri).bytes());
    zip.end();
  } finally {
    handle.close();
  }
  await shareAsync(f.uri, {
    mimeType: 'application/zip',
    dialogTitle: name,
    UTI: 'public.zip-archive',
  });
}
