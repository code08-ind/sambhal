import { describe, expect, it } from 'vitest';
import { suggestWarranty } from './warranty';

const rows = [
  { category: 'appliance', brand: null, part_name: null, months: 12 },
  { category: 'appliance', brand: 'LG', part_name: null, months: 24 },
  { category: 'appliance', brand: 'LG', part_name: 'Compressor', months: 120 },
  { category: 'gadget', brand: null, part_name: null, months: 12 },
];

describe('suggestWarranty', () => {
  it('uses the brand, typed or at the start of the name', () => {
    const lg = { months: 24, brand: 'LG' };
    expect(suggestWarranty(rows, { category: 'appliance', brand: 'lg ', name: 'Fridge' })).toEqual(
      lg,
    );
    expect(suggestWarranty(rows, { category: 'appliance', name: 'LG Washing Machine' })).toEqual(
      lg,
    );
  });
  it('falls back to the category, and not on part of a word', () => {
    const any = { months: 12, brand: null };
    expect(suggestWarranty(rows, { category: 'appliance', name: 'Lgrand heater' })).toEqual(any);
    expect(
      suggestWarranty(rows, { category: 'appliance', brand: 'Voltas', name: 'LG AC' }),
    ).toEqual(any);
    expect(suggestWarranty(rows, { category: 'gadget', name: 'LG phone' })).toEqual(any);
  });
  it('says nothing when it does not know', () => {
    expect(suggestWarranty(rows, { category: 'vehicle', name: 'Car' })).toBeNull();
    expect(suggestWarranty([], { category: 'appliance', name: 'Fridge' })).toBeNull();
  });
});
