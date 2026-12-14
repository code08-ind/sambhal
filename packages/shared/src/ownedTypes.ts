// Things the user owns, picked on "What do you own" during onboarding (FR-AUTH-4).
// Saved on the profile as `reminder_defaults.owned_types`; later steps use them to suggest items
// and renewal reminders (MVP steps 2 and 4). Order is the order of the tiles on screen.

/** Item categories in the database (02_DB_DESIGN.md, items.category) */
export type ItemCategory =
  'appliance' | 'electronics' | 'vehicle' | 'furniture' | 'gadget' | 'other';

/** Renewal kinds in the database (renewal_kind enum) */
export type RenewalKind =
  | 'puc'
  | 'vehicle_insurance'
  | 'health_insurance'
  | 'servicing'
  | 'amc'
  | 'subscription'
  | 'id_document'
  | 'other';

export interface OwnedTypeInfo {
  /** Category for a suggested item, or null when the thing is a policy, not an item */
  itemCategory: ItemCategory | null;
  /** Renewals worth suggesting for it */
  renewals: readonly RenewalKind[];
}

export const ownedTypeInfo = {
  fridge: { itemCategory: 'appliance', renewals: [] },
  ac: { itemCategory: 'appliance', renewals: ['servicing'] },
  washing_machine: { itemCategory: 'appliance', renewals: [] },
  tv: { itemCategory: 'electronics', renewals: [] },
  phone: { itemCategory: 'gadget', renewals: [] },
  laptop: { itemCategory: 'electronics', renewals: [] },
  car: { itemCategory: 'vehicle', renewals: ['vehicle_insurance', 'puc', 'servicing'] },
  bike: { itemCategory: 'vehicle', renewals: ['vehicle_insurance', 'puc', 'servicing'] },
  water_purifier: { itemCategory: 'appliance', renewals: ['servicing'] },
  inverter: { itemCategory: 'electronics', renewals: [] },
  health_insurance: { itemCategory: null, renewals: ['health_insurance'] },
  other: { itemCategory: 'other', renewals: [] },
} as const satisfies Record<string, OwnedTypeInfo>;

export type OwnedType = keyof typeof ownedTypeInfo;

export const ownedTypes = Object.keys(ownedTypeInfo) as OwnedType[];

const known = new Set<string>(ownedTypes);

/**
 * Reads owned types from saved JSON (the profile, possibly written by a newer app): keeps only
 * known keys, once each, in screen order.
 */
export function readOwnedTypes(value: unknown): OwnedType[] {
  if (!Array.isArray(value)) return [];
  const picked = new Set(
    value.filter((v): v is OwnedType => typeof v === 'string' && known.has(v)),
  );
  return ownedTypes.filter((t) => picked.has(t));
}
