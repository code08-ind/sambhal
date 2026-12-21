// The recovery code on paper: a PDF to keep, or the phone's print dialog. The PDF is removed from the
// app's cache once it has been shared, so no copy stays behind in the app.
import { File, Paths } from 'expo-file-system';
import { printAsync, printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

export async function savePdf(html: string, name: string): Promise<void> {
  const { uri } = await printToFileAsync({ html, width: 595, height: 842 });
  const f = new File(Paths.cache, `${name}.pdf`);
  if (f.exists) f.delete();
  new File(uri).moveSync(f);
  try {
    await shareAsync(f.uri, {
      mimeType: 'application/pdf',
      dialogTitle: name,
      UTI: 'com.adobe.pdf',
    });
  } finally {
    if (f.exists) f.delete();
  }
}

export async function printHtml(html: string): Promise<void> {
  await printAsync({ html });
}
