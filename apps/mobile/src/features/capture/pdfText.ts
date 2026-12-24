// The words in a PDF that has them (a shop's own invoice, not a scan), read on the phone (FR-CAP-4).
// Enough of the PDF format for bills: text and where it stands, put back into lines so "Grand Total"
// and its amount end up beside each other. Returns '' when there are none or they can't be read.
import {
  decodePDFRawStream,
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from 'pdf-lib';

const MAX_FILE = 6 * 1024 * 1024;
const MAX_PAGES = 10;
/** Drawing instructions read in one file: a picture-heavy PDF must not stop the phone */
const MAX_CONTENT = 3 * 1024 * 1024;
const MAX_DEPTH = 4;

type Matrix = [number, number, number, number, number, number];
const ONE: Matrix = [1, 0, 0, 1, 0, 0];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

// Reading the instructions ------------------------------------------------------------------------

type Token =
  | { is: 'number'; value: number }
  | { is: 'name'; value: string }
  | { is: 'text'; value: string }
  | { is: 'array'; value: Token[] }
  | { is: 'op'; value: string };

const SPACE = /[\0\t\n\f\r ]/;
const ENDS = /[\0\t\n\f\r ()<>[\]{}/%]/;
const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };

const latin = (bytes: Uint8Array) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 32_768)
    out += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return out;
};
const unhex = (hex: string) => {
  const h = hex.replace(/[^0-9a-f]/gi, '');
  return (h.length % 2 ? `${h}0` : h).replace(/../g, (p) => String.fromCharCode(parseInt(p, 16)));
};

/** One letter of `value` is one byte of the PDF's string */
function* tokens(s: string): Generator<Token> {
  let i = 0;
  const lists: Token[][] = [];
  while (i < s.length) {
    const c = s[i]!;
    let token: Token | null = null;
    if (SPACE.test(c)) {
      i++;
      continue;
    }
    if (c === '%') {
      while (i < s.length && s[i] !== '\n' && s[i] !== '\r') i++;
      continue;
    }
    if (c === '(') {
      let depth = 1;
      let text = '';
      for (i++; i < s.length; i++) {
        const d = s[i]!;
        if (d === '\\') {
          const octal = /^[0-7]{1,3}/.exec(s.slice(i + 1, i + 4))?.[0];
          if (octal) {
            text += String.fromCharCode(parseInt(octal, 8) & 255);
            i += octal.length;
          } else {
            const e = s[++i] ?? '';
            if (e === '\r' && s[i + 1] === '\n') i++;
            else if (e !== '\n' && e !== '\r') text += ESCAPES[e] ?? e;
          }
          continue;
        }
        if (d === '(') depth++;
        if (d === ')' && --depth === 0) break;
        text += d;
      }
      i++;
      token = { is: 'text', value: text };
    } else if (c === '<' && s[i + 1] !== '<') {
      const end = s.indexOf('>', i);
      if (end < 0) return;
      token = { is: 'text', value: unhex(s.slice(i + 1, end)) };
      i = end + 1;
    } else if (c === '[') {
      lists.push([]);
      i++;
      continue;
    } else if (c === ']') {
      i++;
      const list = lists.pop();
      if (!list) continue;
      token = { is: 'array', value: list };
    } else if (ENDS.test(c) && c !== '/') {
      i++; // the marks of a dictionary: nothing in them is text
      continue;
    } else {
      let j = i + 1;
      while (j < s.length && !ENDS.test(s[j]!)) j++;
      const word = s.slice(i, j);
      i = j;
      if (c === '/') token = { is: 'name', value: word.slice(1) };
      else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) token = { is: 'number', value: Number(word) };
      else token = { is: 'op', value: word };
      if (word === 'ID') {
        // A small picture inside the instructions: skip its bytes
        const end = s.slice(i).search(/[\0\t\n\f\r ]EI(?![^\0\t\n\f\r ])/);
        if (end < 0) return;
        i += end + 3;
      }
    }
    const list = lists.at(-1);
    if (list) list.push(token);
    else yield token;
  }
}

// Fonts: which letter a code stands for, and how wide it is ----------------------------------------

interface Font {
  /** Bytes of one code */
  size: 1 | 2;
  letter: (code: number) => string;
  /** In thousandths of the font size */
  width: (code: number) => number;
}

const codeOf = (s: string) => [...s].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);
const utf16 = (s: string) => {
  let out = '';
  for (let i = 0; i + 1 < s.length; i += 2) out += String.fromCharCode(codeOf(s.slice(i, i + 2)));
  return out;
};

/** The font's own table from codes to letters (ToUnicode) */
function readCMap(s: string): Map<number, string> {
  const map = new Map<number, string>();
  let args: Token[] = [];
  for (const t of tokens(s)) {
    if (t.is !== 'op') {
      args.push(t);
      continue;
    }
    const text = (x: Token | undefined) => (x?.is === 'text' ? x.value : '');
    if (t.value === 'endbfchar')
      for (let i = 0; i + 1 < args.length; i += 2)
        map.set(codeOf(text(args[i])), utf16(text(args[i + 1])));
    if (t.value === 'endbfrange')
      for (let i = 0; i + 2 < args.length; i += 3) {
        const [from, to] = [codeOf(text(args[i])), codeOf(text(args[i + 1]))];
        const last = args[i + 2]!;
        const first = utf16(text(last));
        for (let c = from; c <= to && c - from < 65_536; c++) {
          if (last.is === 'array') map.set(c, utf16(text(last.value[c - from])));
          else if (first)
            map.set(
              c,
              first.slice(0, -1) +
                String.fromCharCode(first.charCodeAt(first.length - 1) + c - from),
            );
        }
      }
    args = [];
  }
  return map;
}

// Windows' letters where they differ from Latin-1
const WINDOWS = '€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ';
const plain = (code: number) =>
  code >= 128 && code < 160
    ? (WINDOWS[code - 128] ?? '')
    : code < 32
      ? ''
      : String.fromCharCode(code);

// Letter names, for fonts that list their letters by name
// prettier-ignore
const NAMED: Record<string, string> = {
  space: ' ', period: '.', comma: ',', colon: ':', semicolon: ';', hyphen: '-', minus: '-',
  slash: '/', parenleft: '(', parenright: ')', percent: '%', ampersand: '&', at: '@', numbersign: '#',
  asterisk: '*', plus: '+', equal: '=', underscore: '_', quotesingle: "'", quoteright: '’',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
  nine: '9', rupee: '₹', rupeesign: '₹', Rupee: '₹',
};
const byName = (name: string) =>
  NAMED[name] ??
  (name.length === 1
    ? name
    : /^uni[0-9A-F]{4}$/.test(name)
      ? String.fromCharCode(parseInt(name.slice(3), 16))
      : '');

const bytesOf = (o: PDFObject | undefined): Uint8Array | null => {
  if (o instanceof PDFRawStream) return decodePDFRawStream(o).decode();
  if (o instanceof PDFContentStream) return o.getUnencodedContents();
  return null;
};
const numberOf = (o: PDFObject | undefined, or: number) =>
  o instanceof PDFNumber ? o.asNumber() : or;
const nameOf = (o: PDFObject | undefined) => (o instanceof PDFName ? o.decodeText() : '');

function readFont(font: PDFDict): Font {
  const get = (d: PDFDict, key: string) => d.lookup(PDFName.of(key));
  const cmapBytes = bytesOf(get(font, 'ToUnicode'));
  const cmap = cmapBytes ? readCMap(latin(cmapBytes)) : null;

  if (nameOf(get(font, 'Subtype')) === 'Type0') {
    const list = get(font, 'DescendantFonts');
    const inner = list instanceof PDFArray ? list.lookup(0) : undefined;
    const widths = new Map<number, number>();
    let usual = 1000;
    if (inner instanceof PDFDict) {
      usual = numberOf(get(inner, 'DW'), 1000);
      const w = get(inner, 'W');
      if (w instanceof PDFArray)
        for (let i = 0; i + 1 < w.size();) {
          const from = numberOf(w.lookup(i), 0);
          const next = w.lookup(i + 1);
          if (next instanceof PDFArray) {
            for (let k = 0; k < next.size(); k++)
              widths.set(from + k, numberOf(next.lookup(k), usual));
            i += 2;
          } else {
            const each = numberOf(w.lookup(i + 2), usual);
            for (let c = from; c <= numberOf(next, from) && c - from < 65_536; c++)
              widths.set(c, each);
            i += 3;
          }
        }
    }
    return {
      size: 2,
      letter: (c) => cmap?.get(c) ?? '',
      width: (c) => widths.get(c) ?? usual,
    };
  }

  const names = new Map<number, string>();
  const encoding = get(font, 'Encoding');
  const differ = encoding instanceof PDFDict ? get(encoding, 'Differences') : undefined;
  if (differ instanceof PDFArray) {
    let code = 0;
    for (let i = 0; i < differ.size(); i++) {
      const x = differ.lookup(i);
      if (x instanceof PDFNumber) code = x.asNumber();
      else names.set(code++, byName(nameOf(x)));
    }
  }
  const first = numberOf(get(font, 'FirstChar'), 0);
  const w = get(font, 'Widths');
  return {
    size: 1,
    letter: (c) => cmap?.get(c) ?? names.get(c) ?? plain(c),
    width: (c) =>
      w instanceof PDFArray && c >= first && c - first < w.size()
        ? numberOf(w.lookup(c - first), 500)
        : 500,
  };
}

// Pages --------------------------------------------------------------------------------------------

interface Piece {
  x: number;
  y: number;
  end: number;
  size: number;
  text: string;
}

function readContent(
  s: string,
  resources: PDFDict | undefined,
  start: Matrix,
  out: Piece[],
  fonts: Map<PDFDict, Font>,
  depth: number,
): void {
  const inside = (kind: string, name: string) => {
    const all = resources?.lookup(PDFName.of(kind));
    return all instanceof PDFDict ? all.lookup(PDFName.of(name)) : undefined;
  };
  let state = {
    ctm: start,
    font: null as Font | null,
    size: 0,
    gap: 0,
    word: 0,
    scale: 1,
    lead: 0,
  };
  const saved: (typeof state)[] = [];
  let line = ONE;
  let at = ONE;
  let args: Token[] = [];
  const n = (i: number) => {
    const t = args[i];
    return t?.is === 'number' ? t.value : 0;
  };
  const move = (x: number, y: number) => {
    line = times([1, 0, 0, 1, x, y], line);
    at = line;
  };
  const show = (parts: readonly Token[]) => {
    const { font, size } = state;
    if (!font) return;
    let piece: Piece | null = null;
    const finish = () => {
      if (piece?.text.trim()) out.push(piece);
      piece = null;
    };
    for (const part of parts) {
      if (part.is === 'number') {
        const by = (-part.value / 1000) * size * state.scale;
        at = times([1, 0, 0, 1, by, 0], at);
        // Some programs jump to the next column, or make their spaces, this way
        if (part.value < -200) finish();
        continue;
      }
      if (part.is !== 'text') continue;
      for (let i = 0; i + font.size <= part.value.length; i += font.size) {
        const code = codeOf(part.value.slice(i, i + font.size));
        const from = times(at, state.ctm);
        const wide =
          ((font.width(code) / 1000) * size +
            state.gap +
            (font.size === 1 && code === 32 ? state.word : 0)) *
          state.scale;
        at = times([1, 0, 0, 1, wide, 0], at);
        const to = times(at, state.ctm);
        piece ??= {
          x: from[4],
          y: from[5],
          end: from[4],
          size: Math.abs(size) * Math.hypot(from[2], from[3]) || 1,
          text: '',
        };
        piece.text += font.letter(code);
        piece.end = to[4];
      }
    }
    finish();
  };

  for (const t of tokens(s)) {
    if (t.is !== 'op') {
      args.push(t);
      continue;
    }
    switch (t.value) {
      case 'q':
        saved.push({ ...state });
        break;
      case 'Q':
        state = saved.pop() ?? state;
        break;
      case 'cm':
        state.ctm = times([n(0), n(1), n(2), n(3), n(4), n(5)], state.ctm);
        break;
      case 'BT':
        line = at = ONE;
        break;
      case 'Tf': {
        const name = args[0]?.is === 'name' ? args[0].value : '';
        const dict = inside('Font', name);
        state.size = n(1);
        state.font = null;
        if (dict instanceof PDFDict) {
          if (!fonts.has(dict)) fonts.set(dict, readFont(dict));
          state.font = fonts.get(dict)!;
        }
        break;
      }
      case 'Tc':
        state.gap = n(0);
        break;
      case 'Tw':
        state.word = n(0);
        break;
      case 'Tz':
        state.scale = n(0) / 100;
        break;
      case 'TL':
        state.lead = n(0);
        break;
      case 'Td':
        move(n(0), n(1));
        break;
      case 'TD':
        state.lead = -n(1);
        move(n(0), n(1));
        break;
      case 'Tm':
        line = at = [n(0), n(1), n(2), n(3), n(4), n(5)];
        break;
      case 'T*':
        move(0, -state.lead);
        break;
      case 'Tj':
        show(args);
        break;
      case 'TJ':
        show(args[0]?.is === 'array' ? args[0].value : []);
        break;
      case "'":
      case '"':
        move(0, -state.lead);
        show(args.slice(-1));
        break;
      case 'Do': {
        const form = args[0]?.is === 'name' ? inside('XObject', args[0].value) : undefined;
        if (depth >= MAX_DEPTH || !(form instanceof PDFRawStream)) break;
        if (nameOf(form.dict.lookup(PDFName.of('Subtype'))) !== 'Form') break;
        const m = form.dict.lookup(PDFName.of('Matrix'));
        const own =
          m instanceof PDFArray && m.size() === 6
            ? (m.asArray().map((x) => numberOf(x, 0)) as Matrix)
            : ONE;
        const res = form.dict.lookup(PDFName.of('Resources'));
        const data = bytesOf(form);
        if (data && data.length <= MAX_CONTENT)
          readContent(
            latin(data),
            res instanceof PDFDict ? res : resources,
            times(own, state.ctm),
            out,
            fonts,
            depth + 1,
          );
        break;
      }
    }
    args = [];
  }
}

/** Pieces at the same height are one line, left to right; a gap between them is a space, a column's gap two */
function toLines(pieces: Piece[]): string[] {
  const rows: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0]!.y - p.y) < Math.min(row[0]!.size, p.size) * 0.5) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let out = '';
    let end = 0;
    for (const p of row) {
      const gap = p.x - end;
      if (out && gap > p.size * 0.15) out += gap > p.size * 1.2 ? '  ' : ' ';
      out += p.text.replace(/\s+/g, ' ');
      end = p.end;
    }
    return out.replace(/\s{3,}/g, '  ').trim();
  });
}

/**
 * The pictures of a scanned PDF (JPEG, as scanner apps make them), page by page, for the phone to read
 * as photos. Small ones are logos.
 */
export async function pdfPictures(data: Uint8Array): Promise<Uint8Array[]> {
  const out: Uint8Array[] = [];
  try {
    const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return [];
    for (const page of doc.getPages().slice(0, MAX_PAGES)) {
      const all = page.node.Resources()?.lookup(PDFName.of('XObject'));
      if (!(all instanceof PDFDict)) continue;
      for (const [key] of all.entries()) {
        const image = all.lookup(key);
        if (!(image instanceof PDFRawStream)) continue;
        const width = image.dict.lookup(PDFName.of('Width'));
        const filter = image.dict.lookup(PDFName.of('Filter'));
        const kind = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
        if (kind !== PDFName.of('DCTDecode')) continue;
        if (width instanceof PDFNumber && width.asNumber() >= 500) out.push(image.contents);
      }
    }
  } catch {
    // Damaged: kept as it is, just not read
  }
  return out.slice(0, MAX_PAGES);
}

export async function readPdfText(data: Uint8Array): Promise<string> {
  if (!data.length || data.length > MAX_FILE) return '';
  try {
    const doc = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return ''; // the words are scrambled too
    const fonts = new Map<PDFDict, Font>();
    const lines: string[] = [];
    let left = MAX_CONTENT;
    for (const page of doc.getPages().slice(0, MAX_PAGES)) {
      const contents = page.node.Contents();
      const streams: (PDFObject | undefined)[] =
        contents instanceof PDFArray
          ? contents.asArray().map((o) => (o instanceof PDFRef ? doc.context.lookup(o) : o))
          : contents instanceof PDFStream
            ? [contents]
            : [];
      let s = '';
      for (const stream of streams) {
        const bytes = bytesOf(stream);
        if (!bytes) continue;
        left -= bytes.length;
        if (left < 0) break;
        s += `${latin(bytes)}\n`;
      }
      const pieces: Piece[] = [];
      readContent(s, page.node.Resources(), ONE, pieces, fonts, 0);
      lines.push(...toLines(pieces));
      if (left < 0) break;
    }
    return lines.filter(Boolean).join('\n').normalize('NFC');
  } catch {
    return ''; // damaged, or a kind of PDF this doesn't know: kept as it is, just not read
  }
}
