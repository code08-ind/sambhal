import { randomBytes as nodeRandom } from 'node:crypto';
import {
  codeGroups,
  commitmentOf,
  formatCode,
  fromBase64,
  isCompleteCode,
  keyId,
  lockKey,
  matchNumber,
  newAccountKey,
  newPhoneKeys,
  newRecoveryCode,
  normaliseCode,
  offerKeys,
  openFile,
  openRow,
  receiveKey,
  sealFile,
  sealRow,
  sendKey,
  sha256Hex,
  toBase64,
  unlockKey,
} from '../crypto';

const random = (n: number) => new Uint8Array(nodeRandom(n));
const USER = '00000000-0000-0000-0000-00000000000a';

describe('recovery code', () => {
  it('is six groups of four easy-to-read characters, different every time', () => {
    const a = newRecoveryCode(random);
    expect(a).toMatch(/^([0-9A-HJKMNP-TV-Z]{4} ){5}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(codeGroups(a)).toHaveLength(6);
    expect(newRecoveryCode(random)).not.toBe(a);
  });

  it('takes it typed loosely: lower case, dashes, O for 0 and I or L for 1', () => {
    expect(normaliseCode('k7qm-2xvp 9rtd h4wn c8fj 3rys')).toBe('K7QM2XVP9RTDH4WNC8FJ3RYS');
    expect(normaliseCode('O0 Il')).toBe('0011');
    expect(isCompleteCode('k7qm 2xvp 9rtd h4wn c8fj 3rys')).toBe(true);
    expect(isCompleteCode('K7QM 2XVP 9RTD H4WN C8FJ')).toBe(false);
    expect(isCompleteCode('K7QM 2XVP 9RTD H4WN C8FJ 3RYU')).toBe(false); // U is not used
    expect(formatCode('k7qm2xvp9rtdh4wnc8fj3rys')).toBe('K7QM 2XVP 9RTD H4WN C8FJ 3RYS');
  });

  it('opens the server copy of the key only with the right code and account', () => {
    const key = newAccountKey(random);
    const code = newRecoveryCode(random);
    const locked = lockKey(key, code, USER, random);
    expect(locked).toMatch(/^v1\./);
    expect(locked).not.toContain(toBase64(key));
    expect(unlockKey(locked, code.toLowerCase().replace(/ /g, '-'), USER)).toEqual(key);
    expect(unlockKey(locked, newRecoveryCode(random), USER)).toBeNull();
    expect(unlockKey(locked, code, '00000000-0000-0000-0000-00000000000b')).toBeNull();
    expect(unlockKey(locked, 'not a code', USER)).toBeNull();
    expect(unlockKey('v1.AAAA', code, USER)).toBeNull();
  });
});

describe('rows', () => {
  const key = newAccountKey(random);
  const fields = {
    name: 'Passport - Amit',
    serial_no: 'Z1234567',
    notes: 'पासपोर्ट',
    price_paise: null,
  };

  it('seals and opens, with a new nonce each time', () => {
    const a = sealRow(key, 'items', 'i1', fields, random);
    expect(a).not.toContain('Passport');
    expect(sealRow(key, 'items', 'i1', fields, random)).not.toBe(a);
    expect(openRow(key, 'items', 'i1', a)).toEqual(fields);
  });

  it('cannot be opened as another row, with another key, or once changed', () => {
    const a = sealRow(key, 'items', 'i1', fields, random);
    expect(openRow(key, 'items', 'i2', a)).toBeNull();
    expect(openRow(key, 'coverages', 'i1', a)).toBeNull();
    expect(openRow(newAccountKey(random), 'items', 'i1', a)).toBeNull();
    const bytes = fromBase64(a.slice(3))!;
    bytes[bytes.length - 1]! ^= 1;
    expect(openRow(key, 'items', 'i1', `v1.${toBase64(bytes)}`)).toBeNull();
    expect(openRow(key, 'items', 'i1', 'v2.abc')).toBeNull();
  });
});

describe('files', () => {
  const key = newAccountKey(random);
  const pdf = new Uint8Array(nodeRandom(100_000));
  const sum = sha256Hex(pdf);

  it('the same file always gives the same bytes, which are not the file', () => {
    const a = sealFile(key, pdf);
    expect(sealFile(key, pdf)).toEqual(a);
    expect(sha256Hex(a)).not.toBe(sum);
    expect(a.length).toBe(pdf.length + 16);
    expect(openFile(key, a, sum)).toEqual(pdf);
  });

  it('another key or a changed byte gives nothing', () => {
    const a = sealFile(key, pdf);
    expect(openFile(newAccountKey(random), a, sum)).toBeNull();
    const b = a.slice();
    b[10]! ^= 1;
    expect(openFile(key, b, sum)).toBeNull();
    expect(sealFile(newAccountKey(random), pdf)).not.toEqual(a);
  });
});

describe('handing the key to a new phone', () => {
  const exchange = (
    n: { publicKey: string; nonce: string },
    o: { publicKey: string; nonce: string },
  ) => ({
    newPublic: n.publicKey,
    newNonce: n.nonce,
    oldPublic: o.publicKey,
    oldNonce: o.nonce,
  });

  it('commit, offer, reveal: both phones show the same number, and only the new phone opens the key', () => {
    const key = newAccountKey(random);
    const phone = newPhoneKeys(random);
    expect(phone.commitment).toBe(commitmentOf(phone.publicKey, phone.nonce));
    expect(phone.commitment).not.toContain(phone.publicKey);
    const offer = offerKeys(random);
    const x = exchange(phone, offer);
    expect(matchNumber(x)).toMatch(/^\d{3} \d{3}$/);
    const box = sendKey(key, offer, x, USER, random);
    expect(receiveKey(phone, x, box, USER)).toEqual(key);
    const other = newPhoneKeys(random);
    expect(receiveKey(other, exchange(other, offer), box, USER)).toBeNull();
    expect(receiveKey(phone, x, box, 'someone else')).toBeNull();
    // Bound to the whole exchange: another random value gives another number and no key
    const moved = { ...x, oldNonce: offerKeys(random).nonce };
    expect(matchNumber(moved)).not.toBe(matchNumber(x));
    expect(receiveKey(phone, moved, box, USER)).toBeNull();
  });

  it('a server in the middle, with keys of its own, gets two numbers that do not match', () => {
    // It must commit to its key for the old phone before it sees that phone's offer, and send the new
    // phone an offer before that phone reveals: each number is out of its hands
    let same = 0;
    for (let i = 0; i < 200; i++) {
      const phone = newPhoneKeys(random);
      const fakeNew = newPhoneKeys(random); // committed to the old phone
      const offer = offerKeys(random);
      const fakeOld = offerKeys(random); // offered to the new phone
      if (matchNumber(exchange(phone, fakeOld)) === matchNumber(exchange(fakeNew, offer))) same++;
    }
    expect(same).toBe(0);
    // And a key it reveals that isn't the one it committed to is caught
    const phone = newPhoneKeys(random);
    expect(commitmentOf(newPhoneKeys(random).publicKey, phone.nonce)).not.toBe(phone.commitment);
  });

  it('refuses a public key that is not one, or an exchange that is not its own', () => {
    const offer = offerKeys(random);
    const phone = newPhoneKeys(random);
    const x = exchange(phone, offer);
    expect(() =>
      sendKey(newAccountKey(random), offer, { ...x, newPublic: 'abc' }, USER, random),
    ).toThrow();
    expect(() => sendKey(newAccountKey(random), offerKeys(random), x, USER, random)).toThrow();
    expect(receiveKey(phone, { ...x, oldPublic: 'abc' }, 'v1.x', USER)).toBeNull();
    expect(receiveKey(newPhoneKeys(random), x, 'v1.x', USER)).toBeNull();
  });

  it('a key id tells keys apart without showing them', () => {
    const key = newAccountKey(random);
    expect(keyId(key)).toMatch(/^[0-9a-f]{16}$/);
    expect(keyId(key)).toBe(keyId(key));
    expect(keyId(newAccountKey(random))).not.toBe(keyId(key));
  });
});

describe('base64', () => {
  it.each([0, 1, 2, 3, 4, 5, 31, 32, 33])('round-trips %d bytes', (n) => {
    const b = new Uint8Array(nodeRandom(n));
    expect(fromBase64(toBase64(b))).toEqual(b);
  });
});
