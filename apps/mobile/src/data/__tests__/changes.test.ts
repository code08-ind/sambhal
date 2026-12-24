import { dataChangedSoon, keepSame, useDataVersion } from '../changes';

it('keeps the rows that read the same, in the new order', () => {
  const a = { id: 'a', name: 'Fridge' };
  const b = { id: 'b', name: 'TV' };
  const next = keepSame(
    [a, b],
    [
      { id: 'c', name: 'Fan' },
      { id: 'b', name: 'TV' },
      { id: 'a', name: 'Old fridge' },
    ],
  );
  expect(next.map((r) => r.name)).toEqual(['Fan', 'TV', 'Old fridge']);
  expect(next[1]).toBe(b);
  expect(next[2]).not.toBe(a);
});

it('re-reads once for many changes in the background', () => {
  jest.useFakeTimers();
  const before = useDataVersion.getState().version;
  for (let i = 0; i < 5; i++) dataChangedSoon();
  expect(useDataVersion.getState().version).toBe(before);
  jest.runAllTimers();
  expect(useDataVersion.getState().version).toBe(before + 1);
  dataChangedSoon();
  jest.runAllTimers();
  expect(useDataVersion.getState().version).toBe(before + 2);
  jest.useRealTimers();
});
