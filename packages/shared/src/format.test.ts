import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, groupIndian, parseRupees, formatTime } from './format';

describe('formatDate', () => {
  it('writes dates as the designs do', () => {
    expect(formatDate('2028-11-27', 'en')).toBe('27 Nov 2028');
    expect(formatDate('2028-11-27', 'hi')).toBe('27 नवं 2028');
    expect(formatDate('2026-12-05', 'hi')).toBe('5 दिसं 2026');
    expect(formatDate('2026-12-05T09:30:00Z', 'en')).toBe('5 Dec 2026');
  });

  it('rejects other formats', () => {
    expect(() => formatDate('5 Dec 2026', 'en')).toThrow();
    expect(() => formatDate('2026-13-01', 'en')).toThrow();
  });
});

describe('money', () => {
  it('uses Indian grouping', () => {
    expect(groupIndian(482300)).toBe('4,82,300');
    expect(groupIndian(32990)).toBe('32,990');
    expect(groupIndian(999)).toBe('999');
    expect(groupIndian(12345678)).toBe('1,23,45,678');
  });

  it('formats paise as rupees', () => {
    expect(formatMoney(3299000)).toBe('₹32,990');
    expect(formatMoney(48230000)).toBe('₹4,82,300');
    expect(formatMoney(0)).toBe('₹0');
    expect(formatMoney(109950)).toBe('₹1,099.50');
    expect(formatMoney(-59900)).toBe('-₹599');
    expect(() => formatMoney(1.5)).toThrow();
  });
});

describe('parseRupees', () => {
  it.each([
    ['3499', 349900],
    ['₹3,499', 349900],
    [' 1,23,456.78 ', 12345678],
    ['3499.5', 349950],
    ['Rs. 250', 25000],
    ['0', 0],
  ])('reads %s', (text, paise) => {
    expect(parseRupees(text)).toBe(paise);
  });

  it.each(['', 'abc', '-5', '3.499', '₹', '1e5'])('rejects %s', (text) => {
    expect(parseRupees(text)).toBeNull();
  });
});

describe('formatTime', () => {
  it('writes 12-hour times', () => {
    expect(formatTime('09:00', 'en')).toBe('9:00 am');
    expect(formatTime('21:00:00', 'en')).toBe('9:00 pm');
    expect(formatTime('00:30', 'en')).toBe('12:30 am');
    expect(formatTime('12:05', 'en')).toBe('12:05 pm');
  });

  it('writes them in Hindi as the designs do', () => {
    expect(formatTime('21:00', 'hi')).toBe('रात 9:00');
    expect(formatTime('08:00', 'hi')).toBe('सुबह 8:00');
    expect(formatTime('13:30', 'hi')).toBe('दोपहर 1:30');
    expect(formatTime('18:00', 'hi')).toBe('शाम 6:00');
    expect(formatTime('00:30', 'hi')).toBe('रात 12:30');
  });
});
