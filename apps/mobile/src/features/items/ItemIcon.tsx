import { createElement } from 'react';
import { itemIcon } from './look';
import type { Category } from './model';

/** The icon for an item, from its name or else its category */
export function ItemIcon({
  name,
  category,
  size,
  color,
  strokeWidth = 1.75,
}: {
  name: string;
  category: Category;
  size: number;
  color: string;
  strokeWidth?: number;
}) {
  return createElement(itemIcon(name, category), { size, color, strokeWidth });
}
