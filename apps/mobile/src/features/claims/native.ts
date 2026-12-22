// What Claim Mode asks of the phone: a fault photo, the kit PDF (cover page plus the bills, merged
// with pdf-lib), sharing it, and opening WhatsApp, email, the dialer or a web search.
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { PDFDocument } from 'pdf-lib';
import { Linking } from 'react-native';

/** A photo of the fault: the camera, or the gallery if the camera isn't allowed. Null if cancelled. */
export async function takeFaultPhoto(): Promise<string | null> {
  const cam = await requestCameraPermissionsAsync().catch(() => null);
  const res = cam?.granted
    ? await launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 })
    : await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
  return res.canceled ? null : (res.assets[0]?.uri ?? null);
}

/**
 * The photo itself, small, as text in the page: what draws the PDF may not open files by address
 * (Android's doesn't).
 */
export async function photoData(uri: string): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width: 1000 }).renderAsync();
  const { base64 } = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return `data:image/jpeg;base64,${base64}`;
}

export interface KitFile {
  uri: string;
  mime: string;
}

const A4 = { width: 595, height: 842 };

/**
 * One PDF: the cover page (HTML, so Hindi renders), then each bill: PDF pages copied as they are,
 * JPEG and PNG photos fitted to an A4 page. Files that can't be read are left out.
 */
export async function buildKitPdf(
  coverHtml: string,
  files: readonly KitFile[],
  name: string,
): Promise<string> {
  const cover = await printToFileAsync({ html: coverHtml, ...A4 });
  const out = await PDFDocument.create();
  const add = async (bytes: Uint8Array) => {
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  };
  await add(new File(cover.uri).bytesSync());
  for (const f of files) {
    try {
      const bytes = new File(f.uri).bytesSync();
      if (f.mime === 'application/pdf') await add(bytes);
      else if (f.mime === 'image/jpeg' || f.mime === 'image/png') {
        const img = f.mime === 'image/png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        const page = out.addPage([A4.width, A4.height]);
        const s = Math.min((A4.width - 48) / img.width, (A4.height - 48) / img.height, 1);
        const w = img.width * s;
        const h = img.height * s;
        page.drawImage(img, { x: (A4.width - w) / 2, y: (A4.height - h) / 2, width: w, height: h });
      }
    } catch {
      // A damaged or unsupported file (e.g. WebP) is left out rather than failing the kit
    }
  }
  const dest = new File(Paths.cache, `${name.replace(/[^\w\- ]+/g, '').trim() || 'Claim kit'}.pdf`);
  if (dest.exists) dest.delete();
  dest.create();
  dest.write(await out.save());
  return dest.uri;
}

export async function sharePdf(uri: string, title: string): Promise<void> {
  await shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
}

/** Opens a link; false when nothing on the phone can open it */
export async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
