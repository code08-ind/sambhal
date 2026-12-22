/**
 * Pages in a PDF, counted from its page objects ("/Type /Page", not "/Pages"). Good enough for
 * "2 pages" on a card; 1 when it can't tell (compressed object streams hide them).
 */
export function countPdfPages(data: Uint8Array): number {
  // Latin-1 keeps byte offsets; only the ASCII markers matter
  let text = '';
  const step = 65_536;
  for (let i = 0; i < data.length; i += step) {
    text += String.fromCharCode(...data.subarray(i, i + step));
  }
  const n = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
  return Math.max(1, n);
}
