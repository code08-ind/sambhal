import { expect, test } from 'vitest';
import { calendarFile } from './exportIcs';

const file = calendarFile(
  [
    {
      key: 'c:1',
      date: '2026-12-31',
      title: 'LG Fridge, white; warranty ends',
      sub: 'Croma\nDelhi',
    },
    { key: 'r:2', date: '2027-02-28', title: 'वाहन बीमा रिन्यूअल '.repeat(6), sub: '' },
  ],
  new Date('2026-12-25T10:00:00.123Z'),
);

test('a whole day for each date, over the end of a year and a month', () => {
  expect(file).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101');
  expect(file).toContain('DTSTART;VALUE=DATE:20270228\r\nDTEND;VALUE=DATE:20270301');
  expect(file).toContain('DTSTAMP:20261225T100000Z');
});

test('commas, semicolons and new lines are written safely', () => {
  expect(file).toContain('SUMMARY:LG Fridge\\, white\\; warranty ends');
  expect(file).toContain('DESCRIPTION:Croma\\nDelhi');
});

test('long Hindi lines are folded, and come back whole', () => {
  for (const line of file.split('\r\n'))
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(file.replaceAll('\r\n ', '')).toContain(`SUMMARY:${'वाहन बीमा रिन्यूअल '.repeat(6)}`);
});
