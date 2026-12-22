import { formatDate } from '@sambhal/shared';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { CoverageBars, StatusChip, Text, useUi } from '@/ui';
import { CloudOff, Lock } from '@/ui/icons';
import { ItemIcon } from './ItemIcon';
import { Photo } from './ItemPhoto';
import { useItemPhoto } from './photo';
import { inactiveLabel, leadLabel } from './look';
import type { ItemSummary } from './model';

/** Item card on the Items list (Designs/Items): icon tile, name, store · date, status, mini bars */
export function ItemCard({ item, onPress }: { item: ItemSummary; onPress: () => void }) {
  const { t, language, simple } = useUi();
  // The bars repeat the status in a picture: they go first when the name needs the room
  const bigger = usePrefs((s) => s.textBoost > 0);
  const { width, fontScale } = useWindowDimensions();
  const roomy = width >= 360 && fontScale <= 1.3 && !simple && !bigger;
  const { name, palette } = useTheme();
  const photo = useItemPhoto(item.cover_document_id);
  // Extra private, and this phone has no key yet: no name to show (features/private)
  const title = item.locked ? t('private.lockedName') : item.name;
  const sub = [
    item.store_name,
    item.purchase_date ? formatDate(item.purchase_date, language) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const status = item.inactive
    ? inactiveLabel(item, t)
    : item.lead
      ? leadLabel(item.lead, t)
      : t('items.noCoverage');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        item.sealed ? t('private.chip') : null,
        sub,
        status,
        item.unbacked ? t('freeLimit.notBacked') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      className={`flex-row items-center gap-4 rounded-lg bg-surface p-4 active:opacity-90 ${name === 'highContrast' ? 'border border-ink-900' : ''} ${item.inactive ? 'opacity-70' : ''}`}
    >
      <View className="h-14 w-14 items-center justify-center rounded-md bg-surface-2">
        {photo ? (
          <View className="h-14 w-14 overflow-hidden rounded-md">
            <Photo uri={photo} />
          </View>
        ) : (
          <ItemIcon
            name={item.name}
            category={item.category}
            size={26}
            color={name === 'dark' ? palette.brand600 : palette.brand700}
          />
        )}
        {item.sealed ? (
          <View className="absolute -bottom-1 -right-1 h-6 w-6 items-center justify-center rounded-pill bg-brand-600">
            <Lock size={12} color={palette.onPrimary} strokeWidth={2.25} />
          </View>
        ) : null}
      </View>
      <View className="flex-1 gap-1">
        <Text variant="headline" numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text variant="body" tone="ink-600" numberOfLines={2} tabular>
            {sub}
          </Text>
        ) : null}
        <View className="mt-1 gap-2">
          {!item.inactive && item.lead ? (
            <StatusChip status={item.lead.status} label={status} />
          ) : (
            <Text variant="label" tone="ink-600">
              {status}
            </Text>
          )}
          {item.unbacked ? (
            <View className="flex-row items-center gap-1.5">
              <CloudOff size={16} color={palette.expiring700} />
              <Text variant="label" tone="expiring-700">
                {t('freeLimit.notBacked')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      {roomy && !item.inactive && item.lead ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <CoverageBars
            share={item.lead.share}
            status={item.lead.status}
            size="mini"
            accessibilityLabel=""
          />
        </View>
      ) : null}
    </Pressable>
  );
}
