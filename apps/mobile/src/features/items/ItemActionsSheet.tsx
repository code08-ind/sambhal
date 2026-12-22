// Item actions (Designs/Item actions): edit, add coverage, add a service record (FR-ITEM-6), resale PDF
// (FR-SHR-2), move between vaults (FR-FAM-3), sold / given away / disposed (FR-ITEM-7), archive, delete.
import { makerOf } from '@/features/claims/kit';
import { goBack } from '@/lib/nav';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { db } from '@/db/client';
import { config } from '@/lib/config';
import { useTheme } from '@/theme/ThemeProvider';
import { BottomSheet, Button, Text, useUi } from '@/ui';
import {
  Archive,
  ArrowRightLeft,
  Gift,
  Headset,
  IndianRupee,
  Link2,
  Lock,
  Pencil,
  Recycle,
  Share2,
  ShieldPlus,
  Trash2,
  Undo2,
  Wrench,
  type LucideIcon,
} from '@/ui/icons';
import { canBePrivate } from '@/features/private/model';
import { deleteItem, type Item, setArchived, setItemStatus } from './model';

export function ActionRow({
  icon: Icon,
  label,
  hint,
  onPress,
  destructive,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={onPress}
      className={`min-h-14 flex-row items-center gap-4 rounded-md px-2 py-2 active:bg-surface-2 ${destructive ? 'mt-2 bg-expired-50' : ''}`}
    >
      <Icon
        size={24}
        color={destructive ? palette.expired700 : palette.ink900}
        strokeWidth={1.75}
      />
      <View className="flex-1">
        <Text
          variant="bodyL"
          weight={destructive ? '600' : '500'}
          tone={destructive ? 'expired-700' : 'ink-900'}
        >
          {label}
        </Text>
        {hint ? (
          <Text variant="body" tone="ink-600">
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function ItemActionsSheet({
  item,
  visible,
  onClose,
  onMove,
}: {
  item: Item;
  visible: boolean;
  onClose: () => void;
  /** Opens the move sheet; left out when there is no other vault to move to */
  onMove?: { label: string; open: () => void };
}) {
  const { t } = useUi();
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Start fresh each time the sheet opens (React's "adjust state when a prop changes" pattern)
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setConfirmDelete(false);
  }

  const run = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const go = (
    path:
      | '/items/[id]/edit'
      | '/items/[id]/coverage'
      | '/items/[id]/service-record'
      | '/items/[id]/handover'
      | '/items/[id]/share'
      | '/items/[id]/private',
  ) => run(() => router.push({ pathname: path, params: { id: item.id } }));
  const active = item.status === 'active';
  const stop = t('itemActions.remindersStop');

  if (confirmDelete) {
    return (
      <BottomSheet
        visible={visible}
        onClose={onClose}
        title={t('itemActions.deleteTitle', { name: item.name })}
      >
        <Text variant="body" tone="ink-600">
          {t('itemActions.deleteBody')}
        </Text>
        <View className="mt-6 gap-3">
          <Button
            label={t('common.delete')}
            variant="destructive"
            block
            onPress={run(() => {
              deleteItem(db, item.id);
              goBack();
            })}
          />
          <Button
            label={t('common.cancel')}
            variant="secondary"
            block
            onPress={() => setConfirmDelete(false)}
          />
        </View>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title={item.name}>
      <View className="gap-1">
        <ActionRow
          icon={Pencil}
          label={t('itemActions.editDetails')}
          onPress={go('/items/[id]/edit')}
        />
        <ActionRow
          icon={ShieldPlus}
          label={t('itemActions.addCoverage')}
          onPress={go('/items/[id]/coverage')}
        />
        <ActionRow
          icon={Wrench}
          label={t('itemActions.addService')}
          onPress={go('/items/[id]/service-record')}
        />
        <ActionRow
          icon={Share2}
          label={t('itemActions.resale')}
          onPress={go('/items/[id]/handover')}
        />
        <ActionRow
          icon={Headset}
          label={t('ask.findCentre')}
          onPress={run(() =>
            router.push({ pathname: '/service-centres', params: { brand: makerOf(item) } }),
          )}
        />
        {/* The link opens a page of the website, so there must be one */}
        {/* Extra private: only a thing in the person's own vault (features/private) */}
        {!item.sealed && canBePrivate(db, item.id) ? (
          <ActionRow
            icon={Lock}
            label={t('private.action')}
            hint={t('private.actionHint')}
            onPress={go('/items/[id]/private')}
          />
        ) : null}
        {config.siteUrl && !item.sealed ? (
          <ActionRow
            icon={Link2}
            label={t('shareLink.action')}
            hint={t('shareLink.actionHint')}
            onPress={go('/items/[id]/share')}
          />
        ) : null}
        {onMove ? (
          <ActionRow icon={ArrowRightLeft} label={onMove.label} onPress={run(onMove.open)} />
        ) : null}
      </View>
      <View className="my-3 h-px bg-line" />
      <View className="gap-1">
        {active ? (
          <>
            <ActionRow
              icon={IndianRupee}
              label={t('itemActions.markSold')}
              hint={stop}
              onPress={run(() => setItemStatus(db, item.id, 'sold'))}
            />
            <ActionRow
              icon={Gift}
              label={t('itemActions.markGivenAway')}
              hint={stop}
              onPress={run(() => setItemStatus(db, item.id, 'given_away'))}
            />
            <ActionRow
              icon={Recycle}
              label={t('itemActions.markDisposed')}
              hint={stop}
              onPress={run(() => setItemStatus(db, item.id, 'disposed'))}
            />
          </>
        ) : (
          <ActionRow
            icon={Undo2}
            label={t('itemDetail.undoState')}
            onPress={run(() => setItemStatus(db, item.id, 'active'))}
          />
        )}
        <ActionRow
          icon={Archive}
          label={item.archived_at ? t('itemActions.unarchive') : t('itemActions.archive')}
          onPress={run(() => setArchived(db, item.id, !item.archived_at))}
        />
        <ActionRow
          icon={Trash2}
          label={t('itemActions.delete')}
          destructive
          onPress={() => setConfirmDelete(true)}
        />
      </View>
    </BottomSheet>
  );
}
