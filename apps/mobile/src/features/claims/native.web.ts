// Web preview only: no camera or PDF merging; the kit is the cover page printed by the browser.
import { Linking } from 'react-native';

export async function takeFaultPhoto(): Promise<string | null> {
  return null;
}

export async function photoData(uri: string): Promise<string> {
  return uri;
}

export interface KitFile {
  uri: string;
  mime: string;
}

export async function buildKitPdf(coverHtml: string): Promise<{ uri: string; skipped: number }> {
  return { uri: `data:text/html;charset=utf-8,${encodeURIComponent(coverHtml)}`, skipped: 0 };
}

export async function sharePdf(uri: string): Promise<void> {
  window.open(uri, '_blank');
}

export async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export async function savePdf(uri: string, name: string): Promise<boolean> {
  const a = document.createElement('a');
  a.href = uri;
  a.download = `${name}.html`; // the preview's "PDF" is a page
  a.click();
  return true;
}
