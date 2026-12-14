// Web preview only: downloads instead of the share sheet
function download(data: string, type: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
}

export async function shareCsv(csv: string, name: string): Promise<void> {
  download(csv, 'text/csv', `${name}.csv`);
}

export async function sharePdfHtml(html: string, name: string): Promise<void> {
  download(html, 'text/html', `${name}.html`);
}
