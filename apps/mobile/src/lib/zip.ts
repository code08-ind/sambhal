// A ZIP of files as they are (no compression: bills are JPEGs and PDFs, already small), written piece
// by piece so a big backup doesn't have to fit in the phone's memory.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]!) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Numbers as ZIP writes them: [value, bytes], smallest byte first */
function pack(...fields: [number, 2 | 4][]): Uint8Array {
  const out: number[] = [];
  for (const [value, size] of fields)
    for (let i = 0; i < size; i++) out.push((value >>> (8 * i)) & 255);
  return Uint8Array.from(out);
}

/** ZIP keeps sizes in 32 bits; stop well before */
const MAX = 0xf0000000;

export function zipWriter(write: (part: Uint8Array) => void, now = new Date()) {
  const entries: { head: Uint8Array; name: Uint8Array; at: number }[] = [];
  let at = 0;
  const put = (part: Uint8Array) => {
    write(part);
    at += part.length;
  };
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  return {
    add(path: string, data: Uint8Array): void {
      if (at + data.length > MAX || entries.length >= 65_000) throw new Error('Too big for a ZIP');
      const name = new TextEncoder().encode(path);
      const head = pack(
        [20, 2], // version needed
        [0x0800, 2], // names are UTF-8
        [0, 2], // stored as it is
        [time, 2],
        [date, 2],
        [crc32(data), 4],
        [data.length, 4],
        [data.length, 4],
        [name.length, 2],
        [0, 2],
      );
      entries.push({ head, name, at });
      put(pack([0x04034b50, 4]));
      put(head);
      put(name);
      put(data);
    },
    end(): void {
      const start = at;
      for (const e of entries) {
        put(pack([0x02014b50, 4], [20, 2]));
        put(e.head);
        put(pack([0, 2], [0, 2], [0, 2], [0, 4], [e.at, 4]));
        put(e.name);
      }
      const size = at - start;
      put(
        pack(
          [0x06054b50, 4],
          [0, 2],
          [0, 2],
          [entries.length, 2],
          [entries.length, 2],
          [size, 4],
          [start, 4],
          [0, 2],
        ),
      );
    },
  };
}

/** Safe as a file or folder name on any computer, Hindi kept */
export const safeName = (s: string): string =>
  s
    // eslint-disable-next-line no-control-regex -- control characters are what must go
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 60)
    .trim() || '-';
