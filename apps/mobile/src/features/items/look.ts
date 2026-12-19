// How an item looks in lists: its icon (the words are in @sambhal/shared).
import { itemLook, type ItemLook } from '@sambhal/shared';
import {
  AirVent,
  BatteryCharging,
  Bike,
  Car,
  CookingPot,
  Droplets,
  Laptop,
  type LucideIcon,
  Package,
  Refrigerator,
  Smartphone,
  Sofa,
  Tv,
  WashingMachine,
} from '@/ui/icons';
import type { Category } from './model';

export { guessCategory, inactiveLabel, leadLabel } from '@sambhal/shared';

const icons: Record<ItemLook, LucideIcon> = {
  fridge: Refrigerator,
  washer: WashingMachine,
  ac: AirVent,
  tv: Tv,
  purifier: Droplets,
  battery: BatteryCharging,
  kitchen: CookingPot,
  laptop: Laptop,
  phone: Smartphone,
  bike: Bike,
  car: Car,
  furniture: Sofa,
  other: Package,
};

export const itemIcon = (name: string, category: Category): LucideIcon =>
  icons[itemLook(name, category)];
