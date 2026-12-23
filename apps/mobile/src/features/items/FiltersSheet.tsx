// Filters (Designs/Filters): status, category, room, vault (for someone in a family) and sort,
// applied with "Show N items".
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFamily } from '@/features/family/useFamily';
import { BottomSheet, Button, Chip, ChipRow, Text, useUi } from '@/ui';
import {
  applyFilters,
  categories,
  type ItemFilters,
  type ItemSummary,
  noFilters,
  roomsInUse,
  type SortBy,
  type StatusFilter,
  type VaultFilter,
} from './model';

export const vaultFilters: { value: VaultFilter; key: 'me' | 'familyShort' | 'both' }[] = [
  { value: 'me', key: 'me' },
  { value: 'family', key: 'familyShort' },
  { value: 'both', key: 'both' },
];
const statuses: StatusFilter[] = ['all', 'covered', 'expiring', 'expired'];
const sorts: { value: SortBy; key: 'items.sortExpiry' | 'items.sortRecent' | 'items.sortPrice' }[] =
  [
    { value: 'expiry', key: 'items.sortExpiry' },
    { value: 'recent', key: 'items.sortRecent' },
    { value: 'price', key: 'items.sortPrice' },
  ];

const toggle = <T,>(list: T[], v: T) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export function FiltersSheet({
  visible,
  onClose,
  items,
  filters,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  /** Active items, to count matches and list rooms */
  items: readonly ItemSummary[];
  filters: ItemFilters;
  onApply: (f: ItemFilters) => void;
}) {
  const { t } = useUi();
  const { family } = useFamily();
  const [draft, setDraft] = useState(filters);
  // Start fresh each time the sheet opens (React's "adjust state when a prop changes" pattern)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(filters);
  }

  const count = applyFilters(items, draft).length;
  const rooms = roomsInUse(items);
  const statusLabel = (s: StatusFilter) => (s === 'all' ? t('items.all') : t(`status.${s}`));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('items.filters')}
      headerAction={
        <Pressable
          accessibilityRole="button"
          onPress={() => setDraft(noFilters)}
          className="min-h-12 justify-center px-2"
        >
          <Text variant="bodyL" weight="600" tone="brand-600">
            {t('items.reset')}
          </Text>
        </Pressable>
      }
      footer={
        <Button
          label={t('items.show', { count })}
          block
          onPress={() => {
            onApply(draft);
            onClose();
          }}
        />
      }
    >
      <View className="gap-6 pt-2">
        <View className="gap-3">
          <Text variant="label" tone="ink-600">
            {t('items.status')}
          </Text>
          <ChipRow>
            {statuses.map((s) => (
              <Chip
                key={s}
                role="radio"
                label={statusLabel(s)}
                selected={draft.status === s}
                onPress={() => setDraft({ ...draft, status: s })}
              />
            ))}
          </ChipRow>
        </View>

        <View className="gap-3">
          <Text variant="label" tone="ink-600">
            {t('items.categoryLabel')}
          </Text>
          <ChipRow>
            {categories.map((c) => (
              <Chip
                key={c}
                label={t(`items.category.${c}`)}
                selected={draft.categories.includes(c)}
                onPress={() => setDraft({ ...draft, categories: toggle(draft.categories, c) })}
              />
            ))}
          </ChipRow>
        </View>

        {rooms.length ? (
          <View className="gap-3">
            <Text variant="label" tone="ink-600">
              {t('items.room')}
            </Text>
            <ChipRow>
              {rooms.map((r) => (
                <Chip
                  key={r}
                  label={r}
                  selected={draft.rooms.includes(r)}
                  onPress={() => setDraft({ ...draft, rooms: toggle(draft.rooms, r) })}
                />
              ))}
            </ChipRow>
          </View>
        ) : null}

        {family ? (
          <View className="gap-3">
            <Text variant="label" tone="ink-600">
              {t('family.vault')}
            </Text>
            <ChipRow>
              {vaultFilters.map(({ value, key }) => (
                <Chip
                  key={value}
                  role="radio"
                  label={t(`family.${key}`)}
                  selected={draft.vault === value}
                  onPress={() => setDraft({ ...draft, vault: value })}
                />
              ))}
            </ChipRow>
          </View>
        ) : null}

        <View
          className="gap-1"
          accessibilityRole="radiogroup"
          accessibilityLabel={t('items.sortBy')}
        >
          <Text variant="label" tone="ink-600" className="mb-2">
            {t('items.sortBy')}
          </Text>
          {sorts.map(({ value, key }, i) => {
            const on = draft.sort === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={t(key)}
                accessibilityState={{ checked: on }}
                onPress={() => setDraft({ ...draft, sort: value })}
                className={`min-h-14 flex-row items-center justify-between ${i < sorts.length - 1 ? 'border-b border-line' : ''}`}
              >
                <Text variant="bodyL">{t(key)}</Text>
                <View
                  className={`h-6 w-6 items-center justify-center rounded-pill border-2 ${on ? 'border-brand-600 bg-brand-600' : 'border-line-strong'}`}
                >
                  {on ? <View className="h-2.5 w-2.5 rounded-pill bg-surface" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}
