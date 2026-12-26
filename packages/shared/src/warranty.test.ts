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
    expect(suggestWarranty(rows, { category: 'appliance', brand: 'lg ', name: 'Cooler' })).toEqual(
      lg,
    );
    expect(suggestWarranty(rows, { category: 'appliance', name: 'LG Cooler' })).toEqual(lg);
    // The brand's own page for that product comes before the row for the whole brand
    expect(suggestWarranty(rows, { category: 'appliance', name: 'LG Fridge' })).toEqual({
      months: 12,
      brand: 'LG',
    });
  });
  it('knows what a brand gives on one product and not on another', () => {
    const plain = rows.filter((d) => d.brand === null);
    const of = (name: string, brand?: string) =>
      suggestWarranty(plain, { category: 'appliance', brand, name });
    expect(of('Samsung Washing Machine 7 kg')).toEqual({ months: 24, brand: 'Samsung' });
    expect(of('Double door fridge', 'samsung')).toEqual({ months: 12, brand: 'Samsung' });
    expect(of('वॉशिंग मशीन', 'LG')).toEqual({ months: 24, brand: 'LG' });
    expect(of('फ़्रिज', 'Bosch')).toEqual({ months: 12, brand: 'Bosch' });
    // For it, not it; a brand not looked up; a product not looked up
    const any = { months: 12, brand: null };
    expect(of('LG washing machine stand')).toEqual(any);
    expect(of('Haier washing machine')).toEqual(any);
    expect(of('Bosch drill')).toEqual(any);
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
