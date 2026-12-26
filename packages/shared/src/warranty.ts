// A usual warranty period to offer when the bill doesn't say (FR-ITEM-4)
import { BRAND_WARRANTY, EXTRA_WORDS, PRODUCT_WORDS, type Product } from './brandWarranty';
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
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()} `;

const has = (text: string, list: readonly string[]) => list.some((w) => text.includes(words(w)));

/** What the brand's own website says for this product, when it was found there */
function fromBrand(typed: string, name: string): { months: number; brand: string } | null {
  const brand = Object.keys(BRAND_WARRANTY).find((b) => typed.startsWith(words(b)));
  const text = words(name);
  if (!brand || has(text, EXTRA_WORDS)) return null;
  const product = (Object.keys(PRODUCT_WORDS) as Product[]).find((k) =>
    has(text, PRODUCT_WORDS[k]),
  );
  const months = product && BRAND_WARRANTY[brand]?.[product];
  return months ? { months, brand } : null;
}

/**
 * The period for this brand and product, else for this brand, else for the category; null when neither is known. The brand is the one
 * typed, or the first words of the name ("LG Washing Machine"). Rows for a part are left alone: the
 * table can't tell which things have that part (a brand's fridge has a compressor, its washer hasn't).
 */
export function suggestWarranty(
  defaults: readonly WarrantyDefault[],
  item: { category: ItemCategory; brand?: string | null; name: string },
): { months: number; brand: string | null } | null {
  const rows = defaults.filter((d) => d.category === item.category && d.part_name === null);
  const typed = words(item.brand?.trim() ? item.brand : item.name);
  const known = rows.length ? fromBrand(typed, item.name) : null;
  if (known) return known;
  const own = rows.find((d) => d.brand !== null && typed.startsWith(words(d.brand)));
  const found = own ?? rows.find((d) => d.brand === null);
  return found ? { months: found.months, brand: found.brand } : null;
}
