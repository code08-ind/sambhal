// How an item looks in lists: its icon and its status label.
import type { TFunction } from 'i18next';
import {
  AirVent,
  BatteryCharging,
  Bike,
  Car,
  CookingPot,
  Droplets,
  Lamp,
  Laptop,
  type LucideIcon,
  Package,
  Refrigerator,
  Smartphone,
  Sofa,
  Tv,
  WashingMachine,
} from '@/ui/icons';
import type { Category, CoverageNow, ItemSummary } from './model';

// Words in the name that say what it is, English and Hindi (checked in order)
const byName: readonly [RegExp, LucideIcon][] = [
  [/fridge|refrigerator|फ़्रिज|फ्रिज/i, Refrigerator],
  [/washing|washer|वॉशिंग/i, WashingMachine],
  [/\b(ac|a\/c)\b|air ?condition|एसी/i, AirVent],
  [/\btv\b|television|bravia|टीवी/i, Tv],
  [/purifier|\bro\b|प्यूरीफायर/i, Droplets],
  [/inverter|battery|इन्वर्टर/i, BatteryCharging],
  [/mixer|grinder|microwave|oven|cooker|kettle|मिक्सर/i, CookingPot],
  [/laptop|macbook|लैपटॉप/i, Laptop],
  [/phone|iphone|galaxy|pixel|फ़ोन|फोन/i, Smartphone],
  [/scooter|bike|activa|motorcycle|बाइक|स्कूटर/i, Bike],
  [/\bcar\b|kia|maruti|hyundai|कार/i, Car],
  [/sofa|bed|table|chair|wardrobe|सोफ़ा/i, Sofa],
];

const byCategory: Record<Category, LucideIcon> = {
  appliance: Refrigerator,
  electronics: Tv,
  vehicle: Car,
  furniture: Sofa,
  gadget: Smartphone,
  other: Package,
};

export function itemIcon(name: string, category: Category): LucideIcon {
  return byName.find(([re]) => re.test(name))?.[1] ?? byCategory[category] ?? Lamp;
}

/** Show the count of days on a covered item when this close to the end (the designs show "41 days left") */
const SHOW_DAYS_WITHIN = 60;

/** Status chip text for a card: "20 days left", "Covered", "Expired" */
export function leadLabel(lead: CoverageNow, t: TFunction): string {
  if (lead.status === 'expired') return t('status.expired');
  if (lead.daysLeft === 0) return t('status.lastDay');
  if (lead.status === 'expiring' || lead.daysLeft <= SHOW_DAYS_WITHIN) {
    return t('status.daysLeft', { count: lead.daysLeft });
  }
  return t('status.covered');
}

/** What happened to an inactive item, for its card ("Sold", "Archived") */
export function inactiveLabel(
  item: Pick<ItemSummary, 'status' | 'archived_at'>,
  t: TFunction,
): string {
  return item.archived_at ? t('items.state.archived') : t(`items.state.${item.status}`);
}

const categoryByIcon = new Map<LucideIcon, Category>([
  [Refrigerator, 'appliance'],
  [WashingMachine, 'appliance'],
  [AirVent, 'appliance'],
  [Droplets, 'appliance'],
  [CookingPot, 'appliance'],
  [Tv, 'electronics'],
  [BatteryCharging, 'electronics'],
  [Laptop, 'electronics'],
  [Smartphone, 'gadget'],
  [Bike, 'vehicle'],
  [Car, 'vehicle'],
  [Sofa, 'furniture'],
]);

/** A category from the name ("Samsung fridge" -> appliance), or null when the name doesn't say */
export function guessCategory(name: string): Category | null {
  const hit = byName.find(([re]) => re.test(name));
  return hit ? (categoryByIcon.get(hit[1]) ?? null) : null;
}
