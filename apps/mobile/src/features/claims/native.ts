// What Claim Mode asks of the phone: a fault photo, the kit PDF (cover page plus the bills, merged
// with pdf-lib), sharing it, and opening WhatsApp, email, the dialer or a web search.
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from 'expo-image-picker';
import { ResultCode, startActivityAsync } from 'expo-intent-launcher';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';
import { PDFDocument, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import { Linking, Platform } from 'react-native';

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
 * photos fitted to an A4 page. `skipped`: files that couldn't go in (damaged, or a PDF with a
 * password, whose pages would come out blank), so the screen can say so.
 */
export async function buildKitPdf(
  coverHtml: string,
  files: readonly KitFile[],
  name: string,
): Promise<{ uri: string; skipped: number }> {
  const cover = await printToFileAsync({ html: coverHtml, ...A4 });
  const out = await PDFDocument.create();
  const add = async (bytes: Uint8Array) => {
    const src = await PDFDocument.load(bytes); // throws when it is encrypted
    for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
  };
  await add(new File(cover.uri).bytesSync());
  // Numbered: our own pages and the photos, which have room for it. A bill's PDF is left as it is.
  const numbered = out.getPages();
  let skipped = 0;
  for (const f of files) {
    try {
      if (f.mime === 'application/pdf') {
        await add(new File(f.uri).bytesSync());
        continue;
      }
      // pdf-lib takes JPEG and PNG only
      const uri = f.mime === 'image/webp' ? await asJpeg(f.uri) : f.uri;
      const bytes = new File(uri).bytesSync();
      const img = f.mime === 'image/png' ? await out.embedPng(bytes) : await out.embedJpg(bytes);
      const page = out.addPage([A4.width, A4.height]);
      const s = Math.min((A4.width - 48) / img.width, (A4.height - 48) / img.height, 1);
      const w = img.width * s;
      const h = img.height * s;
      page.drawImage(img, { x: (A4.width - w) / 2, y: (A4.height - h) / 2, width: w, height: h });
      numbered.push(page);
    } catch {
      skipped++; // left out rather than failing the kit
    }
  }
  await numberPages(out, numbered);
  const dest = new File(Paths.cache, `${name.replace(/[^\w\- ]+/g, '').trim() || 'Claim kit'}.pdf`);
  if (dest.exists) dest.delete();
  dest.create();
  dest.write(await out.save());
  return { uri: dest.uri, skipped };
}

async function numberPages(pdf: PDFDocument, pages: readonly PDFPage[]) {
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const all = pdf.getPages();
  for (const page of pages) {
    const text = `Sambhal  |  ${all.indexOf(page) + 1} / ${all.length}`;
    page.drawText(text, {
      x: page.getWidth() - 40 - font.widthOfTextAtSize(text, 8),
      y: 13,
      size: 8,
      font,
      color: rgb(0.36, 0.37, 0.4),
    });
  }
}

async function asJpeg(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  return (await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG })).uri;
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

/**
 * Saves the PDF where the person says: Android's own "Save as" page, opened at Downloads. On iOS the
 * share sheet has "Save to Files". False when they closed it without saving.
 */
export async function savePdf(uri: string, name: string): Promise<boolean> {
  if (Platform.OS !== 'android') {
    await sharePdf(uri, name);
    return false; // iOS doesn't say what they chose
  }
  const { resultCode, data } = await startActivityAsync('android.intent.action.CREATE_DOCUMENT', {
    category: 'android.intent.category.OPENABLE',
    type: 'application/pdf',
    extra: { 'android.intent.extra.TITLE': `${fileName(name)}.pdf` },
  });
  if (resultCode !== ResultCode.Success || !data) return false;
  new File(data).write(new File(uri).bytesSync());
  return true;
}

const fileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, ' ').trim();
