// Small pieces the dashboard's screens share
import {
  type CoverageStatus,
  filledBars,
  formatDate,
  type ItemLook,
  itemLook,
} from '@sambhal/shared';
import { coverageTitle, leadLabel, type Translate } from '@sambhal/shared';
import {
  AirVent,
  BatteryCharging,
  Bike,
  Car,
  CookingPot,
  Droplets,
  Gem,
  IdCard,
  Laptop,
  type LucideIcon,
  Package,
  Refrigerator,
  ShieldCheck,
  Smartphone,
  Sofa,
  Tv,
  WashingMachine,
} from 'lucide-react';
import type { Lang } from '@/site';
import type { Coverage, Item } from './data';

/** What every screen is given */
export interface Ui {
  lang: Lang;
  t: Translate;
  today: string;
}

// The same pictures as the app (apps/mobile items/look.ts)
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
  papers: IdCard,
  policy: ShieldCheck,
  jewel: Gem,
  other: Package,
};

export function ItemIcon({ name, category }: Pick<Item, 'name' | 'category'>) {
  const Icon = icons[itemLook(name, category)];
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-brand-600">
      <Icon size={20} strokeWidth={1.75} aria-hidden />
    </span>
  );
}

const chip: Record<CoverageStatus, string> = {
  covered: 'bg-covered-50 text-covered-600',
  expiring: 'bg-expiring-50 text-expiring-700',
  expired: 'bg-expired-50 text-expired-700',
};
const pill = 'inline-block whitespace-nowrap rounded-pill px-3 py-1 text-caption font-semibold';

export function StatusChip({ lead, t }: { lead: Coverage | null; t: Translate }) {
  if (!lead) return <span className="text-caption text-ink-600">{t('items.noCoverage')}</span>;
  return <span className={`${pill} ${chip[lead.status]}`}>{leadLabel(lead, t)}</span>;
}

const fill: Record<CoverageStatus, string> = {
  covered: 'bg-covered-dot',
  expiring: 'bg-expiring-dot',
  expired: 'bg-expired-dot',
};

/** Coverage Bars (06_DESIGN_DOC.md section 5.6): 20 on the detail card, 10 in the table */
export function Bars({
  coverage: c,
  count,
  ui: { t, lang },
}: {
  coverage: Pick<Coverage, 'kind' | 'part_name' | 'share' | 'status' | 'daysLeft' | 'ends_on'>;
  count: 10 | 20;
  ui: Ui;
}) {
  const filled = filledBars(c.share, count);
  const date = formatDate(c.ends_on, lang);
  const kind = coverageTitle(c, t);
  return (
    <span
      role="img"
      aria-label={
        c.status === 'expired'
          ? t('coverage.a11yExpired', { kind, date })
          : t('coverage.a11y', {
              kind,
              days: c.daysLeft,
              date,
              percent: Math.round(c.share * 100),
            })
      }
      className={count === 20 ? 'flex h-10 max-w-[234px] gap-1.5' : 'flex h-4 w-16 gap-0.5'}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={`flex-1 rounded-pill ${i < filled ? fill[c.status] : 'bg-line'}`}
        />
      ))}
    </span>
  );
}
