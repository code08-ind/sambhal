// Web preview only: the browser's print dialog, which can also save a PDF
function printPage(html: string) {
  const w = window.open('', '_blank', 'noopener=no');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}

export async function savePdf(html: string, _name: string): Promise<void> {
  printPage(html);
}

export async function printHtml(html: string): Promise<void> {
  printPage(html);
}
