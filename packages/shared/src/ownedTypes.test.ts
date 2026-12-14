import { describe, expect, it } from 'vitest';
import { ownedTypeInfo, ownedTypes, readOwnedTypes } from './ownedTypes';

describe('owned types', () => {
  it('has the 12 tiles of What do you own, in screen order', () => {
    expect(ownedTypes).toEqual([
      'fridge',
      'ac',
      'washing_machine',
      'tv',
      'phone',
      'laptop',
      'car',
      'bike',
      'water_purifier',
      'inverter',
      'health_insurance',
      'other',
    ]);
  });

  it('suggests insurance and PUC for vehicles, and no item for health insurance', () => {
    expect(ownedTypeInfo.car.renewals).toContain('puc');
    expect(ownedTypeInfo.bike.renewals).toContain('vehicle_insurance');
    expect(ownedTypeInfo.health_insurance.itemCategory).toBeNull();
  });

  it('reads saved values safely', () => {
    expect(readOwnedTypes(undefined)).toEqual([]);
    expect(readOwnedTypes('car')).toEqual([]);
    expect(readOwnedTypes(['car', 'boat', 3, 'fridge', 'car'])).toEqual(['fridge', 'car']);
  });
});
