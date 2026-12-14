// Saving and sharing an export on the phone
import { File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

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
  const { uri } = await printToFileAsync({ html, width: 595, height: 842 });
  const f = new File(Paths.cache, `${name}.pdf`);
  if (f.exists) f.delete();
  new File(uri).moveSync(f);
  await shareAsync(f.uri, { mimeType: 'application/pdf', dialogTitle: name, UTI: 'com.adobe.pdf' });
}
