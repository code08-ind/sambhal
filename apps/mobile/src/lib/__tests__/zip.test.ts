import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crc32, safeName, zipWriter } from '../zip';

it('counts CRC-32 the way everyone does', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

it('writes a ZIP that another program opens, Hindi names and all', () => {
  const parts: Uint8Array[] = [];
  const zip = zipWriter((p) => parts.push(p), new Date(2026, 11, 22, 10, 30));
  const picture = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
  zip.add('वॉशिंग मशीन/बिल.pdf', picture);
  zip.add('export.csv', new TextEncoder().encode('type,name'));
  zip.end();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  try {
    const file = path.join(dir, 'x.zip');
    fs.writeFileSync(file, Buffer.concat(parts));
    // Python checks every name, size and checksum
    const seen = execFileSync('python3', [
      '-c',
      'import sys,zipfile,json\nz=zipfile.ZipFile(sys.argv[1])\nprint(json.dumps([z.testzip(),[[i.filename,i.file_size,i.date_time] for i in z.infolist()]]))',
      file,
    ]);
    expect(JSON.parse(seen.toString())).toEqual([
      null,
      [
        ['वॉशिंग मशीन/बिल.pdf', 70_000, [2026, 12, 22, 10, 30, 0]],
        ['export.csv', 9, [2026, 12, 22, 10, 30, 0]],
      ],
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

it('makes names safe on any computer', () => {
  expect(safeName(' TV: 55" / Sony ')).toBe('TV 55 Sony');
  expect(safeName('../..')).toBe('-');
  expect(safeName('कार का बीमा')).toBe('कार का बीमा');
});
