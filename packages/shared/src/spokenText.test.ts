import { describe, expect, it } from 'vitest';
import { readNumber, wordKey } from './spokenNumbers';
import { readSpoken } from './spokenText';

const TODAY = '2026-12-05'; // a Saturday

/** Just the values */
const read = (text: string) =>
  Object.fromEntries(Object.entries(readSpoken(text, TODAY)).map(([k, f]) => [k, f.value]));
const num = (text: string) => readNumber(text.split(' ').map(wordKey), 0)?.value;

describe('numbers as they are said', () => {
  it.each([
    ['54,990', 54990],
    ['fifty four thousand nine hundred ninety', 54990],
    ['fifty four thousand nine hundred and ninety', 54990],
    ['one lakh twenty thousand', 120000],
    ['1.5 lakh', 150000],
    ['2 lakh 35 thousand 500', 235500],
    ['five hundred', 500],
    ['54 हज़ार 990', 54990],
    ['चौवन हज़ार नौ सौ नब्बे', 54990],
    ['चौवन हजार नौ सौ निन्यानबे', 54999],
    ['डेढ़ लाख', 150000],
    ['ढाई हज़ार', 2500],
    ['साढ़े पाँच हज़ार', 5500],
    ['सवा लाख', 125000],
    ['सवा दो लाख', 225000],
    ['पौने दो लाख', 175000],
    ['डेढ़ सौ', 150],
    ['एक करोड़', 10000000],
  ])('%s', (text, value) => expect(num(text)).toBeCloseTo(value));

  it('stops where the number does', () => {
    expect(num('fifty five fifty four')).toBe(55);
    expect(num('rupees')).toBeUndefined();
  });
});

describe('readSpoken', () => {
  it('reads the sentences in the designs', () => {
    const all = {
      name: 'Sony TV',
      brand: 'Sony',
      store: 'Reliance Digital',
      date: '2026-12-04',
      total: 5499000,
      months: 12,
    };
    expect(
      read('Bought a Sony TV from Reliance Digital yesterday for 54,990 with 1 year warranty'),
    ).toEqual(all);
    expect(read('कल Reliance Digital से 54,990 में 1 साल की वारंटी के साथ Sony TV खरीदा')).toEqual(all);
  });

  it.each<[string, Record<string, unknown>]>([
    [
      'samsung fridge from croma 24900 rupees',
      { name: 'Samsung fridge', brand: 'Samsung', store: 'Croma', total: 2490000 },
    ],
    [
      'I bought an LG washing machine for ₹32,990 on 28th November at Croma, two years warranty',
      {
        name: 'LG washing machine',
        brand: 'LG',
        store: 'Croma',
        total: 3299000,
        date: '2026-11-28',
        months: 24,
      },
    ],
    [
      'new iPhone 15 from Amazon three days ago for seventy thousand rupees',
      { name: 'iPhone 15', store: 'Amazon', date: '2026-12-02', total: 7000000 },
    ],
    [
      'Voltas 1.5 ton AC 38 thousand with one year warranty and ten years on compressor',
      {
        name: 'Voltas 1.5 ton AC',
        brand: 'Voltas',
        total: 3800000,
        months: 12,
        parts: [{ part: 'Compressor', months: 120 }],
      },
    ],
    [
      'Sony 55 inch 4K TV 55k from Sharma Electronics last Monday',
      {
        name: 'Sony 55 inch 4K TV',
        brand: 'Sony',
        store: 'Sharma Electronics',
        total: 5500000,
        date: '2026-11-30',
      },
    ],
    [
      'Prestige mixer grinder 55 thousand 2 year warranty',
      { name: 'Prestige mixer grinder', brand: 'Prestige', total: 5500000, months: 24 },
    ],
    [
      'Whirlpool fridge guarantee one and a half years',
      { name: 'Whirlpool fridge', brand: 'Whirlpool', months: 18 },
    ],
    ['sofa from my local shop warranty of 18 months', { name: 'Sofa', months: 18 }],
    [
      'got a kettle on 3 January 2025 for 1499',
      { name: 'Kettle', date: '2025-01-03', total: 149900 },
    ],
    ['bought a heater on 25 December', { name: 'Heater', date: '2025-12-25' }], // the last one, not the next
    [
      'OnePlus phone 1 year 6 months warranty',
      { name: 'OnePlus phone', brand: 'OnePlus', months: 18 },
    ],
  ])('English: %s', (text, want) => expect(read(text)).toEqual(want));

  it.each<[string, Record<string, unknown>]>([
    [
      'मैंने कल शर्मा इलेक्ट्रॉनिक्स से सैमसंग का फ्रिज पच्चीस हज़ार रुपये में खरीदा दो साल की वारंटी है',
      {
        name: 'सैमसंग फ्रिज',
        brand: 'Samsung',
        store: 'शर्मा इलेक्ट्रॉनिक्स',
        date: '2026-12-04',
        total: 2500000,
        months: 24,
      },
    ],
    [
      'LG की वॉशिंग मशीन क्रोमा से ली 32,990 रुपए',
      { name: 'LG वॉशिंग मशीन', brand: 'LG', store: 'Croma', total: 3299000 },
    ],
    [
      'परसों डेढ़ लाख रुपये में होंडा स्कूटर लिया',
      { name: 'होंडा स्कूटर', brand: 'Honda', date: '2026-12-03', total: 15000000 },
    ],
    [
      'तीन महीने पहले फ्लिपकार्ट से मिक्सर साढ़े तीन हज़ार में लिया एक साल की गारंटी',
      { name: 'मिक्सर', store: 'Flipkart', date: '2026-09-05', total: 350000, months: 12 },
    ],
    ['सोफा पेपरफ्राई से लिया 18000 में', { name: 'सोफा', store: 'Pepperfry', total: 1800000 }],
    ['सोफा गुप्ता फर्नीचर से लिया', { name: 'सोफा', store: 'गुप्ता फर्नीचर' }],
    ['२८ नवंबर को पंखा खरीदा कीमत 1,850', { name: 'पंखा', date: '2026-11-28', total: 185000 }],
    ['पंखा दुकान से लिया डेढ़ साल की वारंटी', { name: 'पंखा', months: 18 }],
    [
      'maine kal Croma se LG fridge liya 30 hazaar mein',
      { name: 'LG fridge', brand: 'LG', store: 'Croma', date: '2026-12-04', total: 3000000 },
    ],
  ])('Hindi: %s', (text, want) => expect(read(text)).toEqual(want));

  it.each<[string, Record<string, unknown>]>([
    [
      'I bought a Samsung fridge from Croma yesterday for 32,990 rupees with 1 year warranty and 10 years on the compressor model number RT28 C3053 serial number 0B2X 4P AT 700123 it is in the kitchen',
      {
        name: 'Samsung fridge',
        brand: 'Samsung',
        store: 'Croma',
        date: '2026-12-04',
        total: 3299000,
        months: 12,
        parts: [{ part: 'Compressor', months: 120 }],
        model: 'RT28C3053',
        serial: '0B2X4PAT700123',
        room: 'Kitchen',
      },
    ],
    [
      'LG washing machine bought on 28 November delivered on 1 December 2 years warranty motor warranty 10 years',
      {
        name: 'LG washing machine',
        brand: 'LG',
        date: '2026-11-28',
        delivery: '2026-12-01',
        months: 24,
        parts: [{ part: 'Motor', months: 120 }],
      },
    ],
    [
      'सैमसंग फ्रिज कल क्रोमा से लिया एक साल की वारंटी कंप्रेसर पर 10 साल किचन में है',
      {
        name: 'सैमसंग फ्रिज',
        brand: 'Samsung',
        store: 'Croma',
        date: '2026-12-04',
        months: 12,
        parts: [{ part: 'Compressor', months: 120 }],
        room: 'Kitchen',
      },
    ],
    // Words that only look like it
    [
      'kitchen chimney from Croma for 12000',
      { name: 'Kitchen chimney', store: 'Croma', total: 1200000 },
    ],
    ['Sony TV latest model for 54,990', { name: 'Sony TV latest', brand: 'Sony', total: 5499000 }],
  ])('everything that was said: %s', (text, want) => expect(read(text)).toEqual(want));

  it('says how sure it is', () => {
    expect(readSpoken('Samsung fridge from Sharma Traders 24900', TODAY)).toMatchObject({
      store: { confidence: 'low' },
      total: { confidence: 'low' },
      name: { confidence: 'high' },
    });
  });

  it('ignores times that cannot be right', () => {
    for (const s of ['3000 years ago', '5 lakh years ago', '100000 months ago', '1 crore days ago'])
      expect(read(`Samsung fridge ${s}`)).toEqual({ name: 'Samsung fridge', brand: 'Samsung' });
  });

  it('never fails, whatever was heard', () => {
    const words =
      'bought tv ₹ rs rupees 5 54,990 12 3000 lakh crore हज़ार डेढ़ साढ़े सौ hundred and और a year years months days साल ago पहले last monday may march 28 2026 31/12/99 warranty वारंटी से from croma शर्मा with का की LG " - 1.5 k'.split(
        ' ',
      );
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647);
    const wrong: string[] = [];
    for (let n = 0; n < 5000; n++) {
      const text = Array.from(
        { length: 1 + (next() % 12) },
        () => words[next() % words.length],
      ).join(' ');
      const { date, total, months } = read(text) as {
        date?: string;
        total?: number;
        months?: number;
      };
      const ok =
        (!date || (date >= '1950-01-01' && date <= TODAY)) &&
        (total === undefined || (Number.isSafeInteger(total) && total > 0)) &&
        (!months || (months >= 1 && months <= 600));
      if (!ok) wrong.push(`${text}: ${JSON.stringify({ date, total, months })}`);
    }
    expect(wrong).toEqual([]);
  }, 30_000); // a busy CI machine is many times slower

  it('takes nothing that was not said', () => {
    expect(read('')).toEqual({});
    expect(read('hello')).toEqual({});
    expect(read('fridge')).toEqual({ name: 'Fridge' });
    expect(read('fridge tomorrow')).not.toHaveProperty('date');
    expect(read('TV on 31 February')).not.toHaveProperty('date');
    expect(read('double door fridge 253 litre 5 star')).not.toHaveProperty('total');
  });
});
