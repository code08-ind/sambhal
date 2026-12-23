// Items (Designs/Items, Items - Empty, Filters; 06_DESIGN_DOC.md section 6.2).
import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useAddSheet } from '@/features/capture/actions';
import { TabList } from '@/features/shell/TabScreen';
import { db } from '@/db/client';
import {
  Button,
  Card,
  DropdownChip,
  IconButton,
  SegmentedControl,
  type SwipeAction,
  SwipeRow,
  Text,
  toast,
  useUi,
} from '@/ui';
import { Archive, Pencil, Plus, SlidersHorizontal, Search } from '@/ui/icons';
import { LimitMeter } from '@/features/limits/LimitMeter';
import { useFamily } from '@/features/family/useFamily';
import { FiltersSheet, vaultFilters } from './FiltersSheet';
import { ItemCard } from './ItemCard';
import {
  activeFilterCount,
  applyFilters,
  groupItems,
  type ItemGroup,
  type ItemSummary,
  noFilters,
  setArchived,
  type StatusFilter,
} from './model';
import { useItemFilters, useItems } from './useItems';

const openItem = (id: string) => router.push({ pathname: '/items/[id]', params: { id } });
const addItem = () => useAddSheet.getState().show();

// An empty shelf (Designs/Items - Empty)
const shelf = require('../../../assets/shelf.jpg');

function EmptyItems() {
  const { t } = useUi();
  return (
    <View className="items-center gap-4 px-4 pt-16">
      <Image
        source={shelf}
        accessibilityIgnoresInvertColors
        style={{ width: 148, height: 148, borderRadius: 28 }}
      />
      <Text variant="bodyL" tone="ink-600" className="text-center">
        {t('items.emptyTitle')}
      </Text>
      <View>
        <Button label={t('items.addFirst')} onPress={addItem} />
      </View>
    </View>
  );
}

function GroupTitle({ group }: { group: ItemGroup }) {
  const { t } = useUi();
  const title =
    group.key === null
      ? t('items.noRoom')
      : group.by === 'category'
        ? t(`items.category.${group.key as 'other'}`)
        : group.key;
  return (
    <Text
      accessibilityRole="header"
      variant="label"
      weight="500"
      tone="ink-600"
      className="mb-3 mt-3 px-1"
    >
      {title}
    </Text>
  );
}

/** Drawn again only when its item changes (useItems keeps the others as they were) */
const ItemRow = memo(function ItemRow({ item, canEdit }: { item: ItemSummary; canEdit: boolean }) {
  const { t } = useUi();
  const quick: SwipeAction[] = [
    {
      icon: Pencil,
      label: t('common.edit'),
      onPress: () => router.push({ pathname: '/items/[id]/edit', params: { id: item.id } }),
    },
    {
      icon: Archive,
      label: t('itemActions.archive'),
      main: true,
      onPress: () => {
        setArchived(db, item.id, true);
        toast({
          message: t('items.archivedToast', { name: item.name }),
          action: { label: t('renewal.undo'), onPress: () => setArchived(db, item.id, false) },
        });
      },
    },
  ];
  return (
    <View className="pb-3">
      <SwipeRow actions={canEdit ? quick : []}>
        <ItemCard item={item} onPress={() => openItem(item.id)} />
      </SwipeRow>
    </View>
  );
});

type Row = { key: string; group: ItemGroup } | { key: string; item: ItemSummary };

export function ItemsScreen() {
  const { t } = useUi();
  const { family, canEdit } = useFamily();
  const { items } = useItems();
  const { filters, setFilters } = useItemFilters();
  const [sheet, setSheet] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const active = items.filter((i) => !i.inactive);
  const inactive = items.filter((i) => i.inactive);
  const shown = applyFilters(active, filters);
  const plain = (list: readonly ItemSummary[]): Row[] =>
    list.map((item) => ({ key: item.id, item }));
  // By price it is one list: in rooms, the dearest thing could be near the bottom
  const rows =
    filters.sort === 'price'
      ? plain(shown)
      : groupItems(shown).flatMap((group): Row[] => [
          { key: `group:${group.key ?? ''}`, group },
          ...plain(group.items),
        ]);
  const filterCount = activeFilterCount(filters);

  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: t('items.all') },
    { value: 'expiring', label: t('status.expiring') },
    { value: 'covered', label: t('status.covered') },
    { value: 'expired', label: t('status.expired') },
  ];

  return (
    <>
      <TabList
        title={t('items.title')}
        actions={
          <>
            {items.length ? (
              <IconButton
                icon={SlidersHorizontal}
                label={filterCount ? `${t('items.filters')}, ${filterCount}` : t('items.filters')}
                badge={filterCount > 0}
                onPress={() => setSheet(true)}
              />
            ) : null}
            <IconButton
              icon={Search}
              label={t('home.search')}
              onPress={() => router.push('/search')}
            />
            <IconButton icon={Plus} label={t('items.add')} onPress={addItem} />
          </>
        }
        rows={rows}
        keyOf={(r) => r.key}
        renderRow={(r) =>
          'group' in r ? (
            <GroupTitle group={r.group} />
          ) : (
            <ItemRow item={r.item} canEdit={!r.item.locked && canEdit(r.item.vault_id)} />
          )
        }
        above={
          <>
            <SegmentedControl
              layout="fill"
              label={t('items.status')}
              value={filters.status}
              onChange={(status) => setFilters({ ...filters, status })}
              options={statusOptions}
            />
            {items.length ? (
              <View className="mb-3 mt-4 flex-row flex-wrap gap-2">
                <DropdownChip
                  label={t('items.categoryLabel')}
                  count={filters.categories.length}
                  onPress={() => setSheet(true)}
                />
                <DropdownChip
                  label={t('items.room')}
                  count={filters.rooms.length}
                  onPress={() => setSheet(true)}
                />
                {family ? (
                  <DropdownChip
                    label={`${t('family.vault')}: ${t(`family.${vaultFilters.find((v) => v.value === filters.vault)!.key}`)}`}
                    onPress={() => setSheet(true)}
                  />
                ) : null}
              </View>
            ) : (
              <EmptyItems />
            )}
          </>
        }
        below={
          <>
            {items.length ? (
              <View className="mt-2">
                <LimitMeter />
              </View>
            ) : null}
            {!shown.length && active.length ? (
              <Card className="mt-3 items-center gap-4">
                <Text variant="bodyL" className="text-center">
                  {t('items.noMatch')}
                </Text>
                <Button
                  label={t('items.clearFilters')}
                  variant="secondary"
                  onPress={() => setFilters(noFilters)}
                />
              </Card>
            ) : null}

            {inactive.length ? (
              <View className="mt-5">
                <View className="flex-row items-center justify-between px-1">
                  <Text
                    accessibilityRole="header"
                    variant="label"
                    weight="500"
                    tone="ink-600"
                    className="flex-1"
                  >
                    {`${t('items.inactiveSection')} (${inactive.length})`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showInactive }}
                    onPress={() => setShowInactive((v) => !v)}
                    className="min-h-12 justify-center px-2"
                  >
                    <Text variant="label" weight="600" tone="brand-600">
                      {showInactive ? t('items.hideInactive') : t('items.showInactive')}
                    </Text>
                  </Pressable>
                </View>
                {showInactive ? (
                  <View className="mt-2 gap-3">
                    {inactive.map((i) => (
                      <ItemCard key={i.id} item={i} onPress={() => openItem(i.id)} />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        }
      />

      <FiltersSheet
        visible={sheet}
        onClose={() => setSheet(false)}
        items={active}
        filters={filters}
        onApply={setFilters}
      />
    </>
  );
}
