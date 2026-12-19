// A usual warranty period to offer when the bill doesn't say (FR-ITEM-4)
import type { ItemCategory } from './ownedTypes';

/** A row of the server's warranty_defaults (02_DB_DESIGN.md section 4.8) */
export interface WarrantyDefault {
  category: string;
  /** Null: for any brand */
  brand: string | null;
  part_name: string | null;
  months: number;
}

const words = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()} `;

/**
 * The period for this brand, else for the category; null when neither is known. The brand is the one
 * typed, or the first words of the name ("LG Washing Machine"). Rows for a part are left alone: the
 * table can't tell which things have that part (a brand's fridge has a compressor, its washer hasn't).
 */
export function suggestWarranty(
  defaults: readonly WarrantyDefault[],
  item: { category: ItemCategory; brand?: string | null; name: string },
): { months: number; brand: string | null } | null {
  const rows = defaults.filter((d) => d.category === item.category && d.part_name === null);
  const typed = words(item.brand?.trim() ? item.brand : item.name);
  const own = rows.find((d) => d.brand !== null && typed.startsWith(words(d.brand)));
  const found = own ?? rows.find((d) => d.brand === null);
  return found ? { months: found.months, brand: found.brand } : null;
}
